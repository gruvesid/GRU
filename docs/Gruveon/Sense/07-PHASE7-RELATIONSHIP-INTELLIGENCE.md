# Sense — Phase 7: Relationship Intelligence

**Phase:** 7 of 8
**Name:** Relationship Intelligence — ER Diagram, Cross-Table Drill-Down, Entity Timeline
**Status:** Planned
**Depends on:** Phase 3 (relationship detection) + Phase 5 (dashboard)

---

## Goal

Surface the relationships between tables visually and interactively. Users see an ER diagram of their data model, can click any record to see its related records across tables (like a CRM detail view), and can trace an entity's timeline. The AI chat in Phase 6 also leverages relationships for join-style answers.

---

## Deliverables

- [ ] ER Diagram view in Data tab (visual graph of tables and relationships)
- [ ] Record detail drawer: click any row → see related records from joined tables
- [ ] Entity timeline: records with date fields shown chronologically
- [ ] Cross-table search: "find all contacts for account X"
- [ ] `GET /projects/:id/records/:recordId/related` API endpoint
- [ ] Relationship editor: user can manually add/remove relationships
- [ ] Data quality score per table (completeness, uniqueness)

---

## 1. ER Diagram Component

**`apps/web/src/components/sense/ERDiagram.tsx`**

Uses a simple SVG-based or React Flow–based layout. No external library required for MVP — use a custom SVG renderer with auto-layout.

### Layout Algorithm

```
1. Place tables as nodes in a grid (3 per row)
2. Draw relationship lines between nodes
3. Highlight FK columns on hover
```

```tsx
'use client';

import { useEffect, useRef, useState } from 'react';

interface Table { id: string; name: string; displayName: string; columns: Column[]; x?: number; y?: number; }
interface Column { name: string; isPrimaryKey: boolean; isForeignKey: boolean; dataType: string; }
interface Relationship { fromTableId: string; fromColumnName: string; toTableId: string; toColumnName: string; confidence: number; }

export function ERDiagram({ tables, relationships }: { tables: Table[]; relationships: Relationship[] }) {
  const TABLE_W = 180;
  const TABLE_H_BASE = 36;
  const COL_H = 24;
  const COLS_SHOWN = 5;
  const GAP_X = 60;
  const GAP_Y = 40;
  const COLS_PER_ROW = 3;

  // Assign positions
  const positioned = tables.map((t, i) => ({
    ...t,
    x: (i % COLS_PER_ROW) * (TABLE_W + GAP_X) + 20,
    y: Math.floor(i / COLS_PER_ROW) * (TABLE_H_BASE + Math.min(t.columns.length, COLS_SHOWN) * COL_H + GAP_Y) + 20,
    h: TABLE_H_BASE + Math.min(t.columns.length, COLS_SHOWN) * COL_H,
  }));

  const tableMap = new Map(positioned.map((t) => [t.id, t]));

  const totalH = Math.ceil(tables.length / COLS_PER_ROW) * 280 + 40;
  const totalW = COLS_PER_ROW * (TABLE_W + GAP_X) + 40;

  return (
    <div className="overflow-auto rounded-xl border bg-muted/10">
      <svg width={totalW} height={totalH} className="font-mono text-xs">
        {/* Relationship lines */}
        {relationships.map((rel, i) => {
          const from = tableMap.get(rel.fromTableId);
          const to = tableMap.get(rel.toTableId);
          if (!from || !to) return null;
          const x1 = from.x + TABLE_W;
          const y1 = from.y + from.h / 2;
          const x2 = to.x;
          const y2 = to.y + to.h / 2;
          const mx = (x1 + x2) / 2;
          return (
            <g key={i}>
              <path
                d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                stroke={rel.confidence >= 0.9 ? '#10b981' : '#d97706'}
                strokeWidth={1.5}
                fill="none"
                strokeDasharray={rel.confidence < 0.8 ? '4,4' : undefined}
                opacity={0.7}
              />
              <circle cx={x2} cy={y2} r={3} fill={rel.confidence >= 0.9 ? '#10b981' : '#d97706'} />
            </g>
          );
        })}

        {/* Table nodes */}
        {positioned.map((table) => (
          <g key={table.id} transform={`translate(${table.x}, ${table.y})`}>
            {/* Header */}
            <rect width={TABLE_W} height={TABLE_H_BASE} rx={6} className="fill-card stroke-border" strokeWidth={1} />
            <rect width={TABLE_W} height={TABLE_H_BASE} rx={6} className="fill-primary/10 stroke-primary/30" strokeWidth={1} />
            <text x={TABLE_W / 2} y={TABLE_H_BASE / 2 + 1} textAnchor="middle" dominantBaseline="middle"
              className="fill-foreground font-semibold text-[11px]">
              {table.displayName ?? table.name}
            </text>

            {/* Columns */}
            {table.columns.slice(0, COLS_SHOWN).map((col, j) => (
              <g key={col.name} transform={`translate(0, ${TABLE_H_BASE + j * COL_H})`}>
                <rect width={TABLE_W} height={COL_H}
                  className={`fill-background stroke-border ${col.isPrimaryKey ? 'fill-amber-50 dark:fill-amber-950/30' : ''}`}
                  strokeWidth={0.5}
                />
                {col.isPrimaryKey && (
                  <text x={8} y={COL_H / 2} dominantBaseline="middle" className="fill-amber-600 text-[9px]">PK</text>
                )}
                {col.isForeignKey && (
                  <text x={8} y={COL_H / 2} dominantBaseline="middle" className="fill-blue-500 text-[9px]">FK</text>
                )}
                <text x={col.isPrimaryKey || col.isForeignKey ? 24 : 8} y={COL_H / 2}
                  dominantBaseline="middle" className="fill-muted-foreground text-[10px]">
                  {col.name.slice(0, 20)}
                </text>
                <text x={TABLE_W - 6} y={COL_H / 2} textAnchor="end"
                  dominantBaseline="middle" className="fill-muted-foreground/60 text-[9px]">
                  {col.dataType}
                </text>
              </g>
            ))}
            {table.columns.length > COLS_SHOWN && (
              <g transform={`translate(0, ${TABLE_H_BASE + COLS_SHOWN * COL_H})`}>
                <rect width={TABLE_W} height={COL_H} className="fill-muted/30 stroke-border" strokeWidth={0.5} />
                <text x={TABLE_W / 2} y={COL_H / 2} textAnchor="middle" dominantBaseline="middle"
                  className="fill-muted-foreground text-[9px]">
                  +{table.columns.length - COLS_SHOWN} more columns
                </text>
              </g>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
```

**Add to Data tab:**
```tsx
<div className="flex gap-2 mb-4">
  <Button size="sm" variant={viewMode === 'list' ? 'default' : 'outline'} onClick={() => setViewMode('list')}>
    <List className="h-3.5 w-3.5 mr-1" />Tables
  </Button>
  <Button size="sm" variant={viewMode === 'er' ? 'default' : 'outline'} onClick={() => setViewMode('er')}>
    <GitMerge className="h-3.5 w-3.5 mr-1" />ER Diagram
  </Button>
</div>

{viewMode === 'er' && <ERDiagram tables={tables} relationships={relationships} />}
{viewMode === 'list' && <TableList ... />}
```

---

## 2. Record Detail Drawer

When a user clicks a row in a `table` dashboard component or Data tab, show a drawer with:
- The full record fields
- Related records from joined tables

**API endpoint:**
```typescript
sense.get('/v1/sense/projects/:id/records/:recordId/related', async (c) => {
  const { id, recordId } = c.req.param();

  // Load the base record
  const base = await query(
    'SELECT data, table_id FROM sense_records WHERE id = ? AND project_id = ?',
    [recordId, id]
  );
  if (!base.rows.length) return c.json({ error: 'Not found' }, 404);
  const baseData = JSON.parse((base.rows[0] as any).data);
  const tableId = (base.rows[0] as any).table_id;

  // Find relationships FROM this table
  const outgoing = await query(
    `SELECT sr.*, sc.name as from_col, st.name as to_table_name, st.id as to_table_id, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_columns sc ON sc.id = sr.from_column_id
     JOIN sense_tables st ON st.id = sr.to_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.from_table_id = ? AND sr.project_id = ?`,
    [tableId, id]
  );

  // Find relationships TO this table
  const incoming = await query(
    `SELECT sr.*, sc.name as to_col, st.name as from_table_name, st.id as from_table_id, sc2.name as from_col
     FROM sense_relationships sr
     JOIN sense_columns sc ON sc.id = sr.to_column_id
     JOIN sense_tables st ON st.id = sr.from_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.from_column_id
     WHERE sr.to_table_id = ? AND sr.project_id = ?`,
    [tableId, id]
  );

  const related: Record<string, unknown[]> = {};

  // Follow outgoing FKs: this record points to related table
  for (const rel of outgoing.rows as any[]) {
    const fkValue = baseData[rel.from_col];
    if (!fkValue) continue;
    const relRecords = await query(
      `SELECT data FROM sense_records
       WHERE table_id = ? AND json_extract(data, '$.${rel.to_col}') = ? LIMIT 1`,
      [rel.to_table_id, String(fkValue)]
    );
    related[rel.to_table_name] = relRecords.rows.map((r: any) => JSON.parse(r.data));
  }

  // Follow incoming FKs: other records point to this record
  const pkCol = await getPrimaryKeyCol(tableId);
  if (pkCol) {
    const pkValue = baseData[pkCol];
    for (const rel of incoming.rows as any[]) {
      const relRecords = await query(
        `SELECT data FROM sense_records
         WHERE table_id = ? AND json_extract(data, '$.${rel.from_col}') = ? LIMIT 10`,
        [rel.from_table_id, String(pkValue)]
      );
      related[rel.from_table_name] = relRecords.rows.map((r: any) => JSON.parse(r.data));
    }
  }

  return c.json({ record: baseData, related });
});
```

**Record Detail Drawer UI:**
```tsx
function RecordDetailDrawer({ recordId, projectId, onClose }: Props) {
  const [data, setData] = useState<{ record: Record<string, unknown>; related: Record<string, unknown[]> } | null>(null);

  useEffect(() => {
    api.get(`/v1/sense/projects/${projectId}/records/${recordId}/related`)
      .then(r => r.json()).then(setData);
  }, [recordId]);

  return (
    <div className="fixed right-0 top-0 bottom-0 w-[480px] bg-background border-l shadow-2xl overflow-y-auto z-50">
      <div className="sticky top-0 flex items-center justify-between px-4 py-3 border-b bg-background/95 backdrop-blur">
        <h3 className="font-semibold">Record Detail</h3>
        <Button size="icon" variant="ghost" onClick={onClose}><X className="h-4 w-4" /></Button>
      </div>

      {data && (
        <div className="p-4 space-y-6">
          {/* Main record fields */}
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Fields</h4>
            <div className="space-y-2">
              {Object.entries(data.record).map(([key, val]) => (
                <div key={key} className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground truncate">{key}</span>
                  <span className="font-medium truncate">{String(val ?? '—')}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Related records */}
          {Object.entries(data.related).map(([tableName, records]) => (
            records.length > 0 && (
              <div key={tableName}>
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  {tableName} ({records.length})
                </h4>
                <div className="space-y-2">
                  {(records as Record<string, unknown>[]).map((r, i) => (
                    <div key={i} className="rounded-lg border bg-muted/10 p-3 text-sm space-y-1">
                      {Object.entries(r).slice(0, 4).map(([k, v]) => (
                        <div key={k} className="grid grid-cols-2 gap-2">
                          <span className="text-muted-foreground">{k}</span>
                          <span className="font-medium truncate">{String(v ?? '—')}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )
          ))}
        </div>
      )}
    </div>
  );
}
```

---

## 3. Entity Timeline

For tables with a detected `date_col`, show records on a vertical timeline.

**`apps/web/src/components/sense/EntityTimeline.tsx`**

```tsx
function EntityTimeline({ records, dateCol, projectId }: Props) {
  const sorted = [...records].sort((a, b) =>
    new Date(a[dateCol] as string).getTime() - new Date(b[dateCol] as string).getTime()
  );

  return (
    <div className="relative pl-6">
      <div className="absolute left-2 top-0 bottom-0 w-0.5 bg-border" />
      {sorted.map((record, i) => (
        <div key={i} className="relative mb-4">
          <div className="absolute -left-4 top-1.5 w-2.5 h-2.5 rounded-full bg-primary border-2 border-background" />
          <div className="rounded-lg border bg-card p-3 text-sm">
            <p className="text-xs text-muted-foreground mb-1">
              {new Date(record[dateCol] as string).toLocaleString()}
            </p>
            {Object.entries(record).filter(([k]) => k !== dateCol).slice(0, 3).map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <span className="text-muted-foreground">{k}:</span>
                <span className="font-medium truncate">{String(v ?? '—')}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
```

---

## 4. Data Quality Score

For each table, compute a quality score based on:
- **Completeness:** % of non-null values per column
- **Uniqueness:** % of unique values in primary key column
- **Freshness:** recency of latest record (based on `date_col`)

**API endpoint:**
```typescript
sense.get('/v1/sense/projects/:id/tables/:tableId/quality', async (c) => {
  const { tableId } = c.req.param();

  const table = await query('SELECT * FROM sense_tables WHERE id = ?', [tableId]);
  const cols = await query('SELECT * FROM sense_columns WHERE table_id = ?', [tableId]);

  const totalRecords = await query('SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?', [tableId]);
  const n = (totalRecords.rows[0] as any).n;

  const colScores: Record<string, number> = {};
  for (const col of cols.rows as any[]) {
    const nullCount = await query(
      `SELECT COUNT(*) as n FROM sense_records
       WHERE table_id = ? AND (json_extract(data, '$.${col.name}') IS NULL OR json_extract(data, '$.${col.name}') = '')`,
      [tableId]
    );
    colScores[col.name] = n > 0 ? 1 - ((nullCount.rows[0] as any).n / n) : 1;
  }

  const completeness = Object.values(colScores).reduce((a, b) => a + b, 0) / Math.max(Object.keys(colScores).length, 1);

  return c.json({
    totalRecords: n,
    completeness: Math.round(completeness * 100),
    columnScores: colScores,
    score: Math.round(completeness * 100),  // 0-100
  });
});
```

**Data quality badge in Data tab:**
```tsx
<Badge
  variant="outline"
  className={`text-xs ${quality >= 80 ? 'text-emerald-600 border-emerald-300' : quality >= 60 ? 'text-amber-600 border-amber-300' : 'text-red-600 border-red-300'}`}
>
  {quality}% complete
</Badge>
```

---

## 5. Cross-Table Search

**API endpoint:**
```typescript
// GET /v1/sense/projects/:id/search?q=acme&tables=accounts,contacts
sense.get('/v1/sense/projects/:id/search', async (c) => {
  const id = c.req.param('id');
  const q = c.req.query('q') ?? '';
  const tableNames = c.req.query('tables')?.split(',').filter(Boolean);

  if (!q) return c.json({ results: [] });

  // Get table IDs
  const tableFilter = tableNames?.length
    ? `AND st.name IN (${tableNames.map(() => '?').join(',')})` : '';
  const tables = await query(
    `SELECT id, name FROM sense_tables WHERE project_id = ? ${tableFilter}`,
    tableNames?.length ? [id, ...tableNames] : [id]
  );

  const results: { tableName: string; records: unknown[] }[] = [];
  for (const table of tables.rows as any[]) {
    // Simple text search across JSON
    const matches = await query(
      `SELECT data FROM sense_records
       WHERE table_id = ? AND data LIKE ? LIMIT 5`,
      [table.id, `%${q}%`]
    );
    if (matches.rows.length > 0) {
      results.push({
        tableName: table.name,
        records: matches.rows.map((r: any) => JSON.parse(r.data)),
      });
    }
  }

  return c.json({ results, query: q });
});
```

**Search bar in Data tab:**
```tsx
<div className="relative">
  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
  <input
    placeholder="Search across all tables…"
    value={globalSearch}
    onChange={(e) => setGlobalSearch(e.target.value)}
    className="pl-9 pr-4 py-2 w-full rounded-lg border bg-background text-sm"
  />
</div>
{searchResults.length > 0 && (
  <div className="rounded-xl border bg-card shadow-lg p-3 space-y-3">
    {searchResults.map((group) => (
      <div key={group.tableName}>
        <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">{group.tableName}</p>
        {group.records.map((r, i) => (
          <div key={i} className="text-sm py-1.5 px-2 hover:bg-muted/50 rounded-md cursor-pointer"
               onClick={() => setSelectedRecord(r)}>
            {Object.values(r as Record<string, unknown>).slice(0, 3).map(String).join(' · ')}
          </div>
        ))}
      </div>
    ))}
  </div>
)}
```

---

## 6. Phase 7 Completion Checklist

### ER Diagram
- [ ] SVG-based ER diagram renders all tables as nodes with columns
- [ ] Relationship lines connect FK columns to target tables
- [ ] High-confidence relationships shown as solid lines, AI-inferred as dashed
- [ ] Toggle between List view and ER Diagram in Data tab
- [ ] Hover on relationship line shows FK column name

### Record Detail Drawer
- [ ] Click any record → drawer opens with all fields
- [ ] Related records fetched via relationship graph (outgoing + incoming FKs)
- [ ] Related records grouped by table name
- [ ] Close drawer button works
- [ ] Drawer closes on escape key

### Data Quality
- [ ] `GET /tables/:tableId/quality` returns completeness score per column
- [ ] Quality badge shown in Data tab table list
- [ ] Green (≥80%) / Amber (60-79%) / Red (<60%) color coding

### Cross-Table Search
- [ ] Search bar in Data tab queries all tables
- [ ] Results grouped by table
- [ ] Click result → opens record detail drawer
- [ ] Works with partial text matches

### Entity Timeline
- [ ] Tables with `date_col` have a "Timeline" view option
- [ ] Records shown chronologically with key fields
- [ ] Toggle between Table view and Timeline view

### Relationship Editor
- [ ] User can manually add a relationship (from table/col → to table/col)
- [ ] User can delete any relationship
- [ ] Manual relationships show `detected_by: 'user'` badge
