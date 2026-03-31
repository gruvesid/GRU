# Sense — Phase 2: Connector Engine

**Phase:** 2 of 8
**Name:** Connector Engine — Schema Discovery & Data Extraction
**Status:** Planned
**Depends on:** Phase 1 (Foundation)

---

## Goal

Implement the actual connector logic: connect to a data source, discover its schema (tables and columns), extract records, and store them in `sense_tables`, `sense_columns`, and `sense_records`. By the end of Phase 2, a user can add a CSV file or Salesforce connector and immediately browse the extracted data in the Data tab.

---

## Deliverables

- [ ] CSV Upload connector (full implementation)
- [ ] REST API connector (configurable generic HTTP)
- [ ] Salesforce connector (reuses existing SF service)
- [ ] Google Sheets connector (reuses existing GSheets service)
- [ ] PostgreSQL connector (connection string based)
- [ ] Schema discovery service (`sense-schema-discovery.ts`)
- [ ] Data extraction service (`sense-data-extractor.ts`)
- [ ] Python AI service: `/sense/analyze-schema` endpoint
- [ ] API: `POST /:id/connectors/:cid/sync` actually extracts data
- [ ] Web: Data tab shows real tables, columns, and sample rows

---

## 1. Connector Architecture

Each connector type implements a common interface:

```typescript
// apps/api/src/services/sense/connector-interface.ts

export interface DiscoveredTable {
  name: string;
  displayName?: string;
  rowCountEstimate?: number;
  primaryKeyCol?: string;
  dateCol?: string;
  columns: DiscoveredColumn[];
}

export interface DiscoveredColumn {
  name: string;
  dataType: 'string' | 'number' | 'boolean' | 'date' | 'json' | 'unknown';
  isNullable: boolean;
  isPrimaryKey: boolean;
  sampleValues: unknown[];
}

export interface ExtractionResult {
  tableName: string;
  records: Record<string, unknown>[];
  totalCount: number;
  cursor?: string;  // for incremental sync: last processed ID or timestamp
  hasMore: boolean;
}

export interface SenseConnector {
  // Introspect available tables and their columns
  discoverSchema(config: Record<string, unknown>): Promise<DiscoveredTable[]>;

  // Extract records for a specific table
  extractRecords(
    config: Record<string, unknown>,
    tableName: string,
    options: { limit: number; cursor?: string }
  ): Promise<ExtractionResult>;
}
```

---

## 2. Connector Implementations

### 2.1 CSV Upload

**File:** `apps/api/src/services/sense/connectors/csv.ts`

The simplest connector: user uploads a CSV file. The upload API endpoint processes it, detects the schema, and stores records.

**API endpoint for upload:**
```
POST /v1/sense/projects/:id/connectors/:cid/upload
Content-Type: multipart/form-data
```

**Implementation:**
```typescript
import { parse } from 'csv-parse/sync';

export async function processCsvUpload(
  buffer: Buffer,
  filename: string
): Promise<{ table: DiscoveredTable; records: Record<string, unknown>[] }> {
  const rows = parse(buffer, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    cast: true,  // auto-cast numbers and booleans
  });

  if (rows.length === 0) throw new Error('CSV file is empty');

  const headers = Object.keys(rows[0]);

  // Detect column types from sample values
  const columns: DiscoveredColumn[] = headers.map((col) => {
    const values = rows.slice(0, 100).map((r: Record<string, unknown>) => r[col]);
    const nonNull = values.filter((v) => v !== null && v !== '');
    return {
      name: col,
      dataType: detectDataType(nonNull),
      isNullable: values.some((v) => v === null || v === ''),
      isPrimaryKey: col.toLowerCase() === 'id',
      sampleValues: nonNull.slice(0, 5),
    };
  });

  // Detect primary key (first column named id, or _id, or first unique col)
  const pkCol = headers.find((h) => /^_?id$/i.test(h) || /^.*_id$/i.test(h));
  // Detect date column
  const dateCol = columns.find((c) => c.dataType === 'date')?.name;

  return {
    table: {
      name: filename.replace(/\.(csv|xlsx?)$/i, '').replace(/[^a-z0-9_]/gi, '_'),
      displayName: filename.replace(/\.(csv|xlsx?)$/i, ''),
      rowCountEstimate: rows.length,
      primaryKeyCol: pkCol,
      dateCol,
      columns,
    },
    records: rows,
  };
}

function detectDataType(values: unknown[]): DiscoveredColumn['dataType'] {
  if (values.length === 0) return 'unknown';
  const sample = values[0];
  if (typeof sample === 'number') return 'number';
  if (typeof sample === 'boolean') return 'boolean';
  if (typeof sample === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(sample)) return 'date';
    return 'string';
  }
  if (typeof sample === 'object') return 'json';
  return 'unknown';
}
```

**Schema discovery:** schema = headers + inferred types from first 100 rows.
**Incremental sync:** not supported for CSV (re-upload replaces data).

---

### 2.2 REST API Connector

**File:** `apps/api/src/services/sense/connectors/rest-api.ts`

Allows connecting any JSON REST API. User configures:
- Base URL
- Auth type (none / API key / Bearer token / Basic auth)
- Endpoints to fetch (list of `{ name, path, method, pagination_key, data_key }`)

```typescript
export interface RestApiConfig {
  baseUrl: string;
  authType: 'none' | 'api_key' | 'bearer' | 'basic';
  authHeader?: string;   // for api_key: header name e.g. "X-API-Key"
  authValue?: string;    // encrypted token/key value
  endpoints: RestEndpoint[];
}

export interface RestEndpoint {
  name: string;         // table name e.g. "customers"
  path: string;         // e.g. "/api/v1/customers"
  method: 'GET';
  dataKey?: string;     // JSON path to records array e.g. "data" or "results"
  paginationKey?: string; // e.g. "next_cursor" or "page"
  maxPages?: number;    // safety limit default 10
}

export class RestApiConnector implements SenseConnector {
  async discoverSchema(config: RestApiConfig): Promise<DiscoveredTable[]> {
    const tables: DiscoveredTable[] = [];
    for (const endpoint of config.endpoints) {
      const data = await this.fetchEndpoint(config, endpoint, { limit: 10 });
      if (data.records.length === 0) continue;
      const sample = data.records[0];
      const columns = Object.keys(sample).map((key) => ({
        name: key,
        dataType: detectDataType([sample[key]]),
        isNullable: true,
        isPrimaryKey: key === 'id',
        sampleValues: data.records.slice(0, 5).map((r) => r[key]),
      }));
      tables.push({ name: endpoint.name, columns, rowCountEstimate: data.totalCount });
    }
    return tables;
  }

  async extractRecords(config: RestApiConfig, tableName: string, opts: { limit: number; cursor?: string }): Promise<ExtractionResult> {
    const endpoint = config.endpoints.find((e) => e.name === tableName);
    if (!endpoint) throw new Error(`Endpoint ${tableName} not configured`);
    return this.fetchEndpoint(config, endpoint, opts);
  }

  private async fetchEndpoint(config: RestApiConfig, endpoint: RestEndpoint, opts: { limit: number; cursor?: string }): Promise<ExtractionResult> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.authType === 'bearer') headers['Authorization'] = `Bearer ${config.authValue}`;
    if (config.authType === 'api_key' && config.authHeader) headers[config.authHeader] = config.authValue ?? '';
    if (config.authType === 'basic') headers['Authorization'] = `Basic ${Buffer.from(config.authValue ?? '').toString('base64')}`;

    const url = new URL(endpoint.path, config.baseUrl);
    const res = await fetch(url.toString(), { headers });
    if (!res.ok) throw new Error(`API returned ${res.status}: ${await res.text()}`);
    const json = await res.json();

    const rawData = endpoint.dataKey ? (json[endpoint.dataKey] ?? json) : (Array.isArray(json) ? json : [json]);
    return {
      tableName: endpoint.name,
      records: rawData,
      totalCount: rawData.length,
      hasMore: false,
    };
  }
}
```

---

### 2.3 Salesforce Connector

**File:** `apps/api/src/services/sense/connectors/salesforce.ts`

Reuses existing Salesforce connector from `apps/api/src/services/connectors/salesforce.ts`. The `config.connector_instance_id` points to an existing connected Salesforce org.

**Schema discovery:** Use SOQL `DESCRIBE` API or Salesforce Metadata API to list all objects and their fields.

**Key objects to auto-suggest:**
- `Account`, `Contact`, `Opportunity`, `Lead`, `Task`, `Event`, `Case`

**Data extraction:** SOQL queries with `ORDER BY Id LIMIT 2000 OFFSET N` for pagination.

```typescript
export class SalesforceConnector implements SenseConnector {
  async discoverSchema(config: { connectorInstanceId: string }): Promise<DiscoveredTable[]> {
    // Call existing SF service to get describeSObjects
    // Returns list of SObjects with field metadata
    const sfService = await getSalesforceClient(config.connectorInstanceId);
    const objects = await sfService.describeGlobal();
    // Filter to queryable, non-system objects
    return objects
      .filter((o: any) => o.queryable && !o.name.endsWith('__History'))
      .map((o: any) => ({
        name: o.name,
        displayName: o.label,
        columns: o.fields?.map((f: any) => ({
          name: f.name,
          displayName: f.label,
          dataType: mapSfType(f.type),
          isPrimaryKey: f.name === 'Id',
          isNullable: f.nillable,
          sampleValues: [],
        })) ?? [],
      }));
  }

  async extractRecords(config: any, tableName: string, opts: { limit: number; cursor?: string }): Promise<ExtractionResult> {
    const sfService = await getSalesforceClient(config.connectorInstanceId);
    const offset = opts.cursor ? parseInt(opts.cursor) : 0;
    const soql = `SELECT FIELDS(ALL) FROM ${tableName} LIMIT ${opts.limit} OFFSET ${offset}`;
    const result = await sfService.query(soql);
    return {
      tableName,
      records: result.records,
      totalCount: result.totalSize,
      cursor: String(offset + result.records.length),
      hasMore: !result.done,
    };
  }
}
```

---

### 2.4 Google Sheets Connector

**File:** `apps/api/src/services/sense/connectors/google-sheets.ts`

Each sheet tab = one table. Uses existing Google Sheets connector.

**Schema discovery:** Read header row of each sheet tab.
**Incremental sync:** Not supported (full refresh each time).

```typescript
export class GoogleSheetsConnector implements SenseConnector {
  async discoverSchema(config: { spreadsheetId: string; connectorInstanceId: string }): Promise<DiscoveredTable[]> {
    const sheets = await getGoogleSheetsClient(config.connectorInstanceId);
    const meta = await sheets.spreadsheets.get({ spreadsheetId: config.spreadsheetId });
    const tables: DiscoveredTable[] = [];
    for (const sheet of meta.data.sheets ?? []) {
      const title = sheet.properties?.title ?? 'Sheet1';
      const data = await sheets.spreadsheets.values.get({
        spreadsheetId: config.spreadsheetId,
        range: `${title}!1:2`,  // header + first row
      });
      const rows = data.data.values ?? [];
      if (rows.length === 0) continue;
      const headers = rows[0];
      const sampleRow = rows[1] ?? [];
      tables.push({
        name: title.replace(/\s+/g, '_').toLowerCase(),
        displayName: title,
        columns: headers.map((h, i) => ({
          name: h,
          dataType: detectDataType([sampleRow[i]]),
          isNullable: true,
          isPrimaryKey: h.toLowerCase() === 'id',
          sampleValues: [sampleRow[i]].filter(Boolean),
        })),
      });
    }
    return tables;
  }
}
```

---

### 2.5 PostgreSQL Connector

**File:** `apps/api/src/services/sense/connectors/postgres.ts`

**Config:** `{ connectionString: "postgresql://user:pass@host:5432/db", tables?: string[] }`

**Security:** Connection strings are encrypted at rest using the existing credential store. Never logged.

```typescript
import { Client } from 'pg';

export class PostgresConnector implements SenseConnector {
  async discoverSchema(config: { connectionString: string; tables?: string[] }): Promise<DiscoveredTable[]> {
    const client = new Client({ connectionString: config.connectionString });
    await client.connect();
    try {
      const res = await client.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ORDER BY table_name
      `);
      const tableNames = config.tables?.length
        ? res.rows.filter((r) => config.tables!.includes(r.table_name))
        : res.rows;

      const tables: DiscoveredTable[] = [];
      for (const { table_name } of tableNames) {
        const colRes = await client.query(`
          SELECT column_name, data_type, is_nullable,
            (SELECT true FROM information_schema.table_constraints tc
             JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
             WHERE tc.constraint_type = 'PRIMARY KEY' AND kcu.table_name = $1
             AND kcu.column_name = c.column_name LIMIT 1) AS is_pk
          FROM information_schema.columns c
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position
        `, [table_name]);

        const countRes = await client.query(`SELECT COUNT(*) FROM "${table_name}"`);
        const sampleRes = await client.query(`SELECT * FROM "${table_name}" LIMIT 5`);

        tables.push({
          name: table_name,
          rowCountEstimate: parseInt(countRes.rows[0].count),
          primaryKeyCol: colRes.rows.find((c) => c.is_pk)?.column_name,
          columns: colRes.rows.map((col) => ({
            name: col.column_name,
            dataType: mapPgType(col.data_type),
            isNullable: col.is_nullable === 'YES',
            isPrimaryKey: col.is_pk === true,
            sampleValues: sampleRes.rows.map((r) => r[col.column_name]).filter((v) => v != null).slice(0, 5),
          })),
        });
      }
      return tables;
    } finally {
      await client.end();
    }
  }

  async extractRecords(config: any, tableName: string, opts: { limit: number; cursor?: string }): Promise<ExtractionResult> {
    const client = new Client({ connectionString: config.connectionString });
    await client.connect();
    try {
      const offset = opts.cursor ? parseInt(opts.cursor) : 0;
      const res = await client.query(`SELECT * FROM "${tableName}" LIMIT $1 OFFSET $2`, [opts.limit, offset]);
      const countRes = await client.query(`SELECT COUNT(*) FROM "${tableName}"`);
      const total = parseInt(countRes.rows[0].count);
      return {
        tableName,
        records: res.rows,
        totalCount: total,
        cursor: String(offset + res.rows.length),
        hasMore: offset + res.rows.length < total,
      };
    } finally {
      await client.end();
    }
  }
}
```

---

## 3. Schema Discovery Service

**File:** `apps/api/src/services/sense/schema-discovery.ts`

Orchestrates discovery for any connector type and persists results to DB.

```typescript
export async function runSchemaDiscovery(
  projectId: string,
  connectorId: string,
  connectorType: string,
  config: Record<string, unknown>
): Promise<void> {
  const connector = getConnectorInstance(connectorType);
  const tables = await connector.discoverSchema(config);

  for (const table of tables) {
    // Upsert sense_table
    const existing = await query(
      'SELECT id FROM sense_tables WHERE connector_id = ? AND name = ?',
      [connectorId, table.name]
    );
    const tableId = existing.rows[0]?.id ?? randomUUID();

    if (existing.rows.length === 0) {
      await query(
        `INSERT INTO sense_tables (id, connector_id, project_id, name, display_name, row_count, primary_key_col, date_col)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [tableId, connectorId, projectId, table.name, table.displayName ?? table.name,
         table.rowCountEstimate ?? 0, table.primaryKeyCol ?? null, table.dateCol ?? null]
      );
    }

    // Upsert columns
    for (const col of table.columns) {
      const existingCol = await query(
        'SELECT id FROM sense_columns WHERE table_id = ? AND name = ?',
        [tableId, col.name]
      );
      if (existingCol.rows.length === 0) {
        await query(
          `INSERT INTO sense_columns (id, table_id, connector_id, project_id, name, data_type, is_nullable, is_primary_key, sample_values)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [randomUUID(), tableId, connectorId, projectId, col.name,
           col.dataType, col.isNullable ? 1 : 0, col.isPrimaryKey ? 1 : 0,
           JSON.stringify(col.sampleValues)]
        );
      }
    }
  }

  // Call Python AI service to enrich with descriptions (async, non-blocking)
  enrichSchemaWithAI(projectId, connectorId).catch(() => {});
}
```

---

## 4. Data Extraction Service

**File:** `apps/api/src/services/sense/data-extractor.ts`

```typescript
const BATCH_SIZE = 500;

export async function extractAllTables(
  projectId: string,
  connectorId: string,
  connectorType: string,
  config: Record<string, unknown>,
  logId: string
): Promise<void> {
  const connector = getConnectorInstance(connectorType);
  const tables = await query(
    'SELECT id, name, last_sync_cursor FROM sense_tables WHERE connector_id = ? AND sync_enabled = 1',
    [connectorId]
  );

  let totalAdded = 0;
  let tablesSynced = 0;

  for (const table of tables.rows as { id: string; name: string; last_sync_cursor: string | null }[]) {
    let cursor = table.last_sync_cursor ?? undefined;
    let hasMore = true;

    while (hasMore) {
      const result = await connector.extractRecords(config, table.name, {
        limit: BATCH_SIZE,
        cursor,
      });

      // Batch upsert records
      for (const record of result.records) {
        const externalId = String(record['id'] ?? record['Id'] ?? record['_id'] ?? '');
        if (externalId) {
          // Check if exists
          const existing = await query(
            'SELECT id FROM sense_records WHERE connector_id = ? AND table_id = ? AND external_id = ?',
            [connectorId, table.id, externalId]
          );
          if (existing.rows.length === 0) {
            await query(
              `INSERT INTO sense_records (id, project_id, connector_id, table_id, external_id, data)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [randomUUID(), projectId, connectorId, table.id, externalId, JSON.stringify(record)]
            );
            totalAdded++;
          }
        } else {
          // No ID — always insert (CSV case)
          await query(
            `INSERT INTO sense_records (id, project_id, connector_id, table_id, data)
             VALUES (?, ?, ?, ?, ?)`,
            [randomUUID(), projectId, connectorId, table.id, JSON.stringify(record)]
          );
          totalAdded++;
        }
      }

      // Update cursor and row count
      cursor = result.cursor;
      hasMore = result.hasMore;

      await query(
        'UPDATE sense_tables SET last_sync_cursor = ?, row_count = ? WHERE id = ?',
        [cursor ?? null, result.totalCount, table.id]
      );
    }

    tablesSynced++;
  }

  // Update sync log
  await query(
    `UPDATE sense_sync_log SET status = 'success', tables_synced = ?, records_added = ?, completed_at = ?
     WHERE id = ?`,
    [tablesSynced, totalAdded, new Date().toISOString(), logId]
  );

  // Update connector stats
  await query(
    `UPDATE sense_connectors SET last_synced_at = ?, record_count = (
      SELECT COUNT(*) FROM sense_records WHERE connector_id = ?
    ), status = 'connected', error_message = NULL WHERE id = ?`,
    [new Date().toISOString(), connectorId, connectorId]
  );
}
```

---

## 5. Python AI Service — Schema Analysis

**File:** `apps/ai-service/app/api/sense_routes.py`

Called after schema discovery to enrich tables and columns with AI-generated descriptions.

```python
@router.post("/analyze-schema")
async def sense_analyze_schema(request: SenseSchemaRequest):
    """
    Given table names + columns + sample values, return:
    - Table descriptions (what this table represents)
    - Column descriptions (what each column means)
    - Detected date column (for time-series charts)
    - Suggested display name (friendly name)
    - Semantic category (entity, event, metric, lookup)
    """
    prompt = f"""
    You are analyzing a database schema from an external data system.

    Tables and columns:
    {json.dumps(request.schema, indent=2)}

    For each table, provide:
    1. A concise description (1-2 sentences) of what this table represents
    2. The most likely date/timestamp column for time-series analysis
    3. A semantic category: entity (core business object), event (activity/log), metric (aggregated numbers), lookup (reference data)
    4. For each column, a brief description of what it stores

    Return as JSON: {{ "tables": [{{ "name": str, "description": str, "date_col": str|null, "category": str, "columns": [{{ "name": str, "description": str }}] }}] }}
    """
    # ... LLM call
```

**Store results back:** The Node.js route calls this endpoint after schema discovery, then UPDATEs `sense_tables.description`, `sense_columns.description`.

---

## 6. API Routes — Sync Trigger

```typescript
// POST /v1/sense/projects/:id/connectors/:cid/sync
// Trigger schema discovery + data extraction for a connector
pulse.post('/v1/sense/projects/:projectId/connectors/:connectorId/sync', async (c) => {
  const user = c.get('user');
  const { projectId, connectorId } = c.req.param();

  // Validate ownership
  const connector = await getConnector(projectId, connectorId, user.id);
  if (!connector) return c.json({ error: 'Connector not found' }, 404);

  // Create sync log entry
  const logId = randomUUID();
  await query(
    `INSERT INTO sense_sync_log (id, project_id, connector_id, status) VALUES (?, ?, ?, 'running')`,
    [logId, projectId, connectorId]
  );

  // Run sync (async - don't await, return immediately)
  runFullSync(projectId, connectorId, connector.connector_type, JSON.parse(connector.config), logId)
    .catch(async (e) => {
      await query(
        `UPDATE sense_sync_log SET status = 'error', error_message = ?, completed_at = ? WHERE id = ?`,
        [e.message, new Date().toISOString(), logId]
      );
      await query(
        `UPDATE sense_connectors SET status = 'error', error_message = ? WHERE id = ?`,
        [e.message, connectorId]
      );
    });

  return c.json({ started: true, logId });
});

async function runFullSync(projectId: string, connectorId: string, type: string, config: Record<string, unknown>, logId: string) {
  await query(`UPDATE sense_connectors SET status = 'syncing' WHERE id = ?`, [connectorId]);
  await runSchemaDiscovery(projectId, connectorId, type, config);
  await extractAllTables(projectId, connectorId, type, config, logId);
  // Phase 3 will add: await indexRecordsToVector(projectId, connectorId);
  // Phase 5 will add: await triggerAutoDashboard(projectId, connectorId);
}
```

---

## 7. Web — Data Tab

**`apps/web/src/app/(app)/sense/projects/[id]/page.tsx`** — Data tab content:

```tsx
{activeTab === 'data' && (
  <div className="space-y-4">
    {tables.map((table) => (
      <Card key={table.id} className="overflow-hidden">
        <CardHeader
          className="cursor-pointer select-none pb-3"
          onClick={() => toggleTableExpanded(table.id)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Table2 className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="font-semibold">{table.displayName ?? table.name}</p>
                <p className="text-xs text-muted-foreground">
                  {table.columnCount} columns · {table.rowCount.toLocaleString()} rows
                  {table.description && ` · ${table.description}`}
                </p>
              </div>
            </div>
            <ChevronDown className={`h-4 w-4 transition-transform ${expandedTables.has(table.id) ? 'rotate-180' : ''}`} />
          </div>
        </CardHeader>
        {expandedTables.has(table.id) && (
          <CardContent className="pt-0">
            {/* Column list */}
            <div className="mb-4 grid grid-cols-2 md:grid-cols-3 gap-2">
              {table.columns.map((col) => (
                <div key={col.name} className="flex items-center gap-2 text-sm rounded-md border px-2 py-1">
                  <span className="text-xs font-mono text-muted-foreground w-14 shrink-0">{col.dataType}</span>
                  <span className="font-medium truncate">{col.displayName ?? col.name}</span>
                  {col.isPrimaryKey && <Badge variant="outline" className="text-xs ml-auto">PK</Badge>}
                </div>
              ))}
            </div>
            {/* Sample records table */}
            <SampleRecordsTable tableId={table.id} projectId={id} />
          </CardContent>
        )}
      </Card>
    ))}
    {tables.length === 0 && (
      <div className="flex flex-col items-center justify-center py-16 rounded-xl border border-dashed">
        <Database className="h-10 w-10 text-muted-foreground/40 mb-3" />
        <p className="font-medium text-muted-foreground">No data yet</p>
        <p className="text-sm text-muted-foreground/60 mt-1">Add a data source and run a sync to see your data here.</p>
      </div>
    )}
  </div>
)}
```

---

## 8. CSV Upload UI

Add file upload flow in the "Add Data Source" connector dialog when `connector_type === 'csv'`:

```tsx
// After connector_type is selected as 'csv':
<div className="border-2 border-dashed rounded-lg p-8 text-center">
  <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
  <p className="text-sm font-medium">Drop your CSV here or click to browse</p>
  <input type="file" accept=".csv,.xlsx" onChange={handleFileSelect} className="hidden" ref={fileInputRef} />
  <Button size="sm" variant="outline" className="mt-3" onClick={() => fileInputRef.current?.click()}>
    Browse file
  </Button>
</div>
```

On file select → `POST /v1/sense/projects/:id/connectors/:cid/upload` with `multipart/form-data` → schema discovery runs immediately → redirect to Data tab.

---

## 9. Phase 2 Completion Checklist

- [ ] CSV connector: upload + schema detection + record storage works end-to-end
- [ ] REST API connector: configurable endpoints, bearer/API key auth, records stored
- [ ] Salesforce connector: uses existing SF connector instance, lists SF objects, extracts records
- [ ] Google Sheets connector: each sheet tab = one table, header row = columns
- [ ] PostgreSQL connector: connection string, schema introspection, paginated record extraction
- [ ] Schema discovery stores to `sense_tables` + `sense_columns`
- [ ] Data extraction stores to `sense_records` (with upsert by `external_id`)
- [ ] `POST /connectors/:cid/sync` triggers full sync, returns `{started, logId}`
- [ ] `GET /tables` lists tables with column count + row count
- [ ] `GET /tables/:tid/records` returns paginated records (limit/offset)
- [ ] Python `/sense/analyze-schema` endpoint enriches table/column descriptions
- [ ] Data tab shows real tables, expandable to columns + sample records
- [ ] CSV upload flow works in UI
- [ ] Sync log entry created and updated per run
- [ ] Connector status reflects `syncing → connected` or `error`
