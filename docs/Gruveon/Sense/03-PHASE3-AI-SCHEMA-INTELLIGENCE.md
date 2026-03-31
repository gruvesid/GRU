# Sense — Phase 3: AI Schema Intelligence

**Phase:** 3 of 8
**Name:** AI Schema Intelligence — Relationship Detection & Vector Indexing
**Status:** Planned
**Depends on:** Phase 2 (Connector Engine — tables and records must exist)

---

## Goal

After data is extracted, make it intelligent. Phase 3 does three things:
1. **Relationship detection** — AI + heuristics find FK links between tables (e.g., `contacts.account_id → accounts.id`)
2. **AI enrichment** — LLM generates human-readable descriptions for each table and column
3. **Vector indexing** — Records are embedded and stored in Qdrant for semantic search and RAG chat (Phase 6)

By the end of Phase 3, the Data tab shows a relationship map, columns have plain-English descriptions, and the foundation for AI chat is in place.

---

## Deliverables

- [ ] `apps/api/src/services/sense/relationship-detector.ts`
- [ ] `apps/ai-service/app/api/sense_routes.py` — `/sense/detect-relationships` + `/sense/analyze-schema`
- [ ] `apps/api/src/services/sense/vector-indexer.ts`
- [ ] Relationships stored in `sense_relationships` table
- [ ] AI descriptions stored in `sense_tables.description` + `sense_columns.description`
- [ ] Records indexed into Qdrant per project
- [ ] Web: Data tab shows relationship indicators and column descriptions
- [ ] Web: ER preview card on Overview tab

---

## 1. Relationship Detection

### 1.1 Heuristic Detection (Fast, No AI)

Run first — catches obvious cases instantly.

**File:** `apps/api/src/services/sense/relationship-detector.ts`

**Rules:**
1. **Exact name match:** `contacts.account_id` → look for a table named `account` or `accounts` with a column `id`
2. **Suffix match:** Any column ending in `_id` or `Id` → try to find matching table
3. **Plural/singular matching:** `user_id` → `users` or `user` table
4. **Common patterns:** `created_by` → `users.id`, `owner_id` → `users.id`

```typescript
export async function detectRelationshipsHeuristic(
  projectId: string
): Promise<void> {
  // Load all tables + columns for this project
  const tables = await query(
    'SELECT id, name FROM sense_tables WHERE project_id = ?',
    [projectId]
  );
  const tableMap = new Map<string, string>(); // name → id
  for (const t of tables.rows as { id: string; name: string }[]) {
    tableMap.set(t.name.toLowerCase(), t.id);
    tableMap.set(singularize(t.name.toLowerCase()), t.id);
  }

  const columns = await query(
    `SELECT sc.id, sc.name, sc.table_id, sc.is_primary_key,
            st.name as table_name
     FROM sense_columns sc
     JOIN sense_tables st ON st.id = sc.table_id
     WHERE sc.project_id = ?`,
    [projectId]
  );

  // Primary key index: tableId → columnId
  const pkMap = new Map<string, string>();
  for (const col of columns.rows as any[]) {
    if (col.is_primary_key) pkMap.set(col.table_id, col.id);
  }

  const relationships: Array<{
    fromTableId: string; fromColId: string;
    toTableId: string; toColId: string;
    confidence: number;
  }> = [];

  for (const col of columns.rows as any[]) {
    if (col.is_primary_key) continue;
    const colName: string = col.name.toLowerCase();

    // Pattern: ends with _id or Id (not the table's own id)
    if (!colName.endsWith('_id') && colName !== 'id') continue;

    // Derive target table name from column name
    const base = colName.replace(/_id$/i, '').replace(/id$/i, '');
    const candidateNames = [base, `${base}s`, `${base}es`];

    for (const candidate of candidateNames) {
      const targetTableId = tableMap.get(candidate);
      if (targetTableId && targetTableId !== col.table_id) {
        const targetPkId = pkMap.get(targetTableId);
        if (targetPkId) {
          relationships.push({
            fromTableId: col.table_id,
            fromColId: col.id,
            toTableId: targetTableId,
            toColId: targetPkId,
            confidence: 0.9,
          });
          break;
        }
      }
    }
  }

  // Store relationships
  for (const rel of relationships) {
    const existing = await query(
      'SELECT id FROM sense_relationships WHERE from_column_id = ? AND to_table_id = ?',
      [rel.fromColId, rel.toTableId]
    );
    if (existing.rows.length === 0) {
      await query(
        `INSERT INTO sense_relationships
           (id, project_id, from_table_id, from_column_id, to_table_id, to_column_id, confidence, detected_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'heuristic')`,
        [randomUUID(), projectId, rel.fromTableId, rel.fromColId, rel.toTableId, rel.toColId, rel.confidence]
      );
    }
  }
}
```

### 1.2 AI-Assisted Detection (Deep)

Called after heuristic pass, for columns not already matched. Sends schema to Python AI service.

**Python endpoint:** `POST /sense/detect-relationships`

```python
@router.post("/detect-relationships")
async def sense_detect_relationships(request: RelationshipRequest):
    """
    Given a project schema (tables + columns), detect likely FK relationships
    that heuristics missed — e.g., 'reporter_id' → users, 'assigned_to' → team_members.
    """
    prompt = f"""
    You are analyzing a database schema to detect relationships between tables.

    Schema:
    {json.dumps(request.schema, indent=2)}

    Already detected relationships (skip these):
    {json.dumps(request.existing_relationships, indent=2)}

    For each column that looks like a foreign key (even with non-standard names like
    'reporter', 'assigned_to', 'created_by', 'owner', 'parent'), suggest the most
    likely related table and column.

    Only include HIGH confidence suggestions (>0.7).

    Return JSON:
    {{
      "relationships": [
        {{
          "from_table": "activities",
          "from_column": "assigned_to",
          "to_table": "users",
          "to_column": "id",
          "confidence": 0.85,
          "reasoning": "assigned_to typically references a user"
        }}
      ]
    }}
    """
    result = await llm_chat_completion(prompt, temperature=0.1)
    return parse_json_response(result)
```

---

## 2. AI Schema Enrichment

**Python endpoint:** `POST /sense/analyze-schema`

Generates descriptions for tables and columns. Called after first schema discovery.

```python
class SchemaEnrichmentRequest(BaseModel):
    project_name: str
    tables: List[dict]  # [{ name, columns: [{ name, data_type, sample_values }] }]

@router.post("/analyze-schema")
async def sense_analyze_schema(request: SchemaEnrichmentRequest):
    prompt = f"""
    You are analyzing the schema of a data system connected to "{request.project_name}".

    For each table and column below, provide plain-English descriptions that a non-technical
    business user would understand.

    Schema:
    {json.dumps(request.tables, indent=2)}

    Return JSON:
    {{
      "tables": [
        {{
          "name": "accounts",
          "description": "Companies or organizations tracked as customers or prospects",
          "display_name": "Accounts",
          "category": "entity",
          "date_col": "created_date",
          "columns": [
            {{
              "name": "annual_revenue",
              "description": "The account's yearly revenue in USD",
              "display_name": "Annual Revenue"
            }}
          ]
        }}
      ]
    }}

    Categories: entity (core business object), event (activity/transaction),
    metric (aggregated data), lookup (reference/config table)
    """
    result = await llm_chat_completion(prompt, temperature=0.1)
    return parse_json_response(result)
```

**Node.js enrichment caller:**
```typescript
export async function enrichSchemaWithAI(projectId: string, connectorId: string): Promise<void> {
  const tables = await query(
    `SELECT st.id, st.name, json_group_array(json_object(
       'name', sc.name, 'data_type', sc.data_type,
       'sample_values', sc.sample_values
     )) as columns
     FROM sense_tables st
     JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.connector_id = ?
     GROUP BY st.id`,
    [connectorId]
  );

  const schema = (tables.rows as any[]).map((t) => ({
    name: t.name,
    columns: JSON.parse(t.columns),
  }));

  const res = await fetch(`${AI_SERVICE_URL}/sense/analyze-schema`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_name: 'Project', tables: schema }),
  });
  const data = await res.json();

  for (const tableResult of data.tables ?? []) {
    const tableRow = (tables.rows as any[]).find((t) => t.name === tableResult.name);
    if (!tableRow) continue;

    await query(
      `UPDATE sense_tables SET description = ?, display_name = ?, date_col = ? WHERE id = ?`,
      [tableResult.description, tableResult.display_name, tableResult.date_col, tableRow.id]
    );

    for (const colResult of tableResult.columns ?? []) {
      await query(
        `UPDATE sense_columns SET description = ?, display_name = ?
         WHERE table_id = ? AND name = ?`,
        [colResult.description, colResult.display_name, tableRow.id, colResult.name]
      );
    }
  }
}
```

---

## 3. Vector Indexing

### 3.1 Qdrant Collection Naming

**Convention:** `sense_{shortProjectId}` where `shortProjectId = projectId.replace(/-/g,'').slice(0,12)`

Example: Project `a1b2c3d4-e5f6-...` → collection `sense_a1b2c3d4e5f6`

### 3.2 What Gets Indexed

Each record is embedded as a single document. The text representation concatenates:
- Table name + display name
- All string/text column values
- Key-value pairs for important fields

```typescript
function recordToIndexText(
  tableName: string,
  tableDescription: string,
  columns: { name: string; description?: string; dataType: string }[],
  record: Record<string, unknown>
): string {
  const parts = [`Table: ${tableName} — ${tableDescription}`];
  for (const col of columns) {
    const val = record[col.name];
    if (val == null || val === '') continue;
    const label = col.description ?? col.name;
    parts.push(`${label}: ${String(val)}`);
  }
  return parts.join('\n');
}
```

**Qdrant payload per point:**
```json
{
  "id": "sense_record_uuid",
  "vector": [0.12, -0.34, ...],
  "payload": {
    "project_id": "...",
    "connector_id": "...",
    "table_id": "...",
    "table_name": "accounts",
    "external_id": "0012500001A2bCdEAF",
    "record_data": { "Name": "Acme Corp", "AnnualRevenue": 5000000 },
    "indexed_at": "2026-03-22T10:00:00Z"
  }
}
```

### 3.3 Indexer Service

**File:** `apps/api/src/services/sense/vector-indexer.ts`

```typescript
import { QdrantClient } from '@qdrant/js-client-rest';

const VECTOR_DIM = 1536; // text-embedding-3-small

export async function indexProjectRecords(
  projectId: string,
  connectorId?: string
): Promise<void> {
  const collectionName = `sense_${projectId.replace(/-/g,'').slice(0,12)}`;

  // Ensure collection exists
  await ensureQdrantCollection(collectionName, VECTOR_DIM);

  // Load records not yet indexed
  const records = await query(
    `SELECT sr.id, sr.data, sr.table_id, sr.external_id,
            st.name as table_name, st.description as table_desc
     FROM sense_records sr
     JOIN sense_tables st ON st.id = sr.table_id
     WHERE sr.project_id = ? AND sr.vector_indexed = 0
     ${connectorId ? 'AND sr.connector_id = ?' : ''}
     LIMIT 500`,
    connectorId ? [projectId, connectorId] : [projectId]
  );

  if (records.rows.length === 0) return;

  // Load column metadata for text generation
  const columns = await query(
    'SELECT table_id, name, description, data_type FROM sense_columns WHERE project_id = ?',
    [projectId]
  );
  const colsByTable = new Map<string, any[]>();
  for (const col of columns.rows as any[]) {
    if (!colsByTable.has(col.table_id)) colsByTable.set(col.table_id, []);
    colsByTable.get(col.table_id)!.push(col);
  }

  const points = [];
  const indexedIds: string[] = [];

  for (const row of records.rows as any[]) {
    const record = JSON.parse(row.data);
    const cols = colsByTable.get(row.table_id) ?? [];
    const text = recordToIndexText(row.table_name, row.table_desc ?? '', cols, record);

    // Get embedding from AI service
    const embedding = await getEmbedding(text);

    points.push({
      id: row.id.replace(/-/g, '').slice(0, 16),  // Qdrant needs uint64 or UUID
      vector: embedding,
      payload: {
        project_id: projectId,
        connector_id: row.connector_id,
        table_id: row.table_id,
        table_name: row.table_name,
        external_id: row.external_id ?? '',
        record_data: record,
        indexed_at: new Date().toISOString(),
      },
    });
    indexedIds.push(row.id);

    // Upsert in batches of 100
    if (points.length >= 100) {
      await qdrantClient.upsert(collectionName, { points });
      await query(
        `UPDATE sense_records SET vector_indexed = 1 WHERE id IN (${indexedIds.map(() => '?').join(',')})`,
        indexedIds
      );
      points.length = 0;
      indexedIds.length = 0;
    }
  }

  // Final batch
  if (points.length > 0) {
    await qdrantClient.upsert(collectionName, { points });
    await query(
      `UPDATE sense_records SET vector_indexed = 1 WHERE id IN (${indexedIds.map(() => '?').join(',')})`,
      indexedIds
    );
  }
}
```

### 3.4 Embedding Service

Reuse existing embedding infrastructure from Orbit/Pulse:
```typescript
async function getEmbedding(text: string): Promise<number[]> {
  const res = await fetch(`${AI_SERVICE_URL}/embed`, {
    method: 'POST',
    body: JSON.stringify({ text }),
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await res.json();
  return data.embedding;
}
```

---

## 4. Web — Relationship Indicators

### Data Tab — Relationship Badges

On each column that has a detected relationship, show a link badge:

```tsx
{col.isForeignKey && col.relationship && (
  <Badge variant="outline" className="text-xs text-blue-600 border-blue-300 ml-auto">
    → {col.relationship.toTableName}
  </Badge>
)}
```

### Overview Tab — ER Preview Card

A compact relationship summary card:

```tsx
<Card>
  <CardHeader className="pb-2">
    <CardTitle className="text-sm flex items-center gap-2">
      <GitMerge className="h-4 w-4 text-violet-500" />
      Detected Relationships
      <Badge variant="outline" className="text-xs">{relationships.length}</Badge>
    </CardTitle>
  </CardHeader>
  <CardContent>
    {relationships.length === 0 ? (
      <p className="text-sm text-muted-foreground">No relationships detected yet. Sync data to analyze.</p>
    ) : (
      <div className="space-y-1.5">
        {relationships.map((rel) => (
          <div key={rel.id} className="flex items-center gap-2 text-sm">
            <span className="font-medium">{rel.fromTableName}</span>
            <span className="text-muted-foreground font-mono text-xs">.{rel.fromColumnName}</span>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-medium">{rel.toTableName}</span>
            <span className="text-muted-foreground font-mono text-xs">.{rel.toColumnName}</span>
            <Badge
              variant="outline"
              className={`text-xs ml-auto ${rel.confidence >= 0.9 ? 'border-emerald-400 text-emerald-600' : 'border-amber-400 text-amber-600'}`}
            >
              {Math.round(rel.confidence * 100)}%
            </Badge>
          </div>
        ))}
      </div>
    )}
  </CardContent>
</Card>
```

---

## 5. API Routes — Relationships + Vector

```
GET  /v1/sense/projects/:id/relationships         → list detected relationships
POST /v1/sense/projects/:id/relationships         → manually add a relationship
DELETE /v1/sense/projects/:id/relationships/:rid  → remove a relationship
POST /v1/sense/projects/:id/index                 → trigger vector indexing
GET  /v1/sense/projects/:id/index/status          → indexing progress
```

**GET /v1/sense/projects/:id/relationships** response:
```json
{
  "relationships": [
    {
      "id": "...",
      "fromTableName": "contacts",
      "fromColumnName": "account_id",
      "toTableName": "accounts",
      "toColumnName": "id",
      "relationshipType": "many_to_one",
      "confidence": 0.9,
      "detectedBy": "heuristic"
    }
  ]
}
```

**Integration with sync:** Phase 2's `runFullSync` is updated to call:
```typescript
await detectRelationshipsHeuristic(projectId);
await detectRelationshipsAI(projectId);
await indexProjectRecords(projectId, connectorId);
```

---

## 6. Phase 3 Completion Checklist

### Relationship Detection
- [ ] Heuristic detector finds `*_id` columns and matches to tables
- [ ] AI detector catches non-standard FK columns
- [ ] Relationships stored in `sense_relationships` with `confidence` + `detected_by`
- [ ] Manual add/delete relationship from UI
- [ ] Relationships shown in Data tab (badge on FK columns)
- [ ] ER preview card on Overview tab

### AI Enrichment
- [ ] `POST /sense/analyze-schema` Python endpoint returns table + column descriptions
- [ ] Node.js calls AI service after schema discovery
- [ ] `sense_tables.description` and `sense_columns.description` populated
- [ ] Descriptions shown in Data tab column list

### Vector Indexing
- [ ] Qdrant collection `sense_{projectId}` created on first sync
- [ ] Records converted to text + embedded
- [ ] Points upserted to Qdrant in batches of 100
- [ ] `sense_records.vector_indexed` flag updated
- [ ] `POST /projects/:id/index` triggers (re)indexing
- [ ] `GET /projects/:id/index/status` returns indexed count vs total
- [ ] Indexing runs automatically after each sync (Phase 4 wires this into the worker)
