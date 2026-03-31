# Sense — Phase 5: Auto Dashboard Generation

**Phase:** 5 of 8
**Name:** Auto Dashboard Generation — AI-Powered Dashboards + Builder
**Status:** Planned
**Depends on:** Phase 3 (AI schema intelligence — table descriptions + relationships)

---

## Goal

After a connector's first sync, automatically generate a default dashboard that gives an immediate visual "sense" of the data. The AI analyzes the schema, sample data, and detected relationships to produce a dashboard specification. A dashboard builder lets users customize from there.

This is the flagship feature of Sense — zero-config intelligence.

---

## Deliverables

- [ ] `apps/ai-service/app/api/sense_routes.py` — `/sense/generate-dashboard` endpoint
- [ ] `apps/api/src/services/sense/dashboard-generator.ts` — orchestration + DB writes
- [ ] Auto-trigger after first successful sync per connector
- [ ] Dashboard builder UI — same pattern as Pulse dashboard builder
- [ ] Component types: kpi, chart_line, chart_bar, chart_pie, chart_area, table, insight, summary, divider
- [ ] Component data resolver — fetches real data from `sense_records` for each component
- [ ] Web: Dashboards tab, dashboard list, dashboard viewer/builder

---

## 1. AI Dashboard Generation

### 1.1 Python Endpoint

**`apps/ai-service/app/api/sense_routes.py`**

```python
class DashboardGenerationRequest(BaseModel):
    project_name: str
    connector_name: str
    tables: List[dict]           # [{ name, display_name, description, row_count, date_col, category, columns: [...] }]
    relationships: List[dict]    # [{ from_table, from_col, to_table, to_col }]
    sample_data: dict            # { table_name: [row, row, ...] } — up to 5 rows per table

@router.post("/generate-dashboard")
async def sense_generate_dashboard(request: DashboardGenerationRequest):
    """
    Given a schema + sample data, generate a dashboard specification.
    Returns a list of dashboard components with type, title, config, and layout position.
    """
    prompt = f"""
    You are building an executive data intelligence dashboard for "{request.project_name}".

    Connected data source: {request.connector_name}

    Tables available:
    {json.dumps([{
        'name': t['name'],
        'display_name': t.get('display_name', t['name']),
        'description': t.get('description', ''),
        'row_count': t.get('row_count', 0),
        'date_col': t.get('date_col'),
        'category': t.get('category', 'entity'),
        'columns': [{{ 'name': c['name'], 'display_name': c.get('display_name'), 'data_type': c['data_type'], 'description': c.get('description') }} for c in t.get('columns', [])]
    } for t in request.tables], indent=2)}

    Relationships detected:
    {json.dumps(request.relationships, indent=2)}

    Sample data (first 5 rows per table):
    {json.dumps(request.sample_data, indent=2)}

    Design a dashboard with 8–12 components that immediately gives a business user a clear
    understanding of this data. Follow these rules:

    1. Start with 2–4 KPI tiles showing key counts or totals (e.g., total accounts, open opportunities, total revenue)
    2. Include 1–2 time-series charts if any table has a date column
    3. Include 1 bar or pie chart showing a distribution or ranking (e.g., opportunities by stage, accounts by industry)
    4. Include 1 data table showing the most important records
    5. Include 1 AI insight text summarizing what the data shows
    6. Use dividers to group related components
    7. Grid is 12 columns wide. x goes 0-11, y starts at 0. KPIs are w=3,h=2. Charts are w=6,h=4. Tables are w=12,h=5. Insights are w=12,h=2. Dividers are w=12,h=1.

    Return JSON:
    {{
      "dashboard_name": "...",
      "description": "...",
      "components": [
        {{
          "type": "kpi|chart_line|chart_bar|chart_pie|chart_area|table|insight|summary|divider",
          "title": "...",
          "x": 0, "y": 0, "w": 3, "h": 2,
          "config": {{
            "table_name": "opportunities",
            "column": "amount",
            "aggregation": "sum|count|avg|max|min",
            "group_by": "stage",
            "date_col": "close_date",
            "chart_type": "bar|line|pie|area",
            "limit": 10,
            "sort": "desc",
            "filter": {{}}
          }},
          "prompt": "Total revenue from all closed-won opportunities"
        }}
      ]
    }}
    """

    result = await llm_chat_completion(prompt, temperature=0.2, max_tokens=4000)
    return parse_json_response(result)
```

### 1.2 Node.js Orchestrator

**`apps/api/src/services/sense/dashboard-generator.ts`**

```typescript
export async function generateAutoDashboard(
  projectId: string,
  connectorId: string,
  userId: string
): Promise<string | null> {
  // Check: only generate once per connector
  const existing = await query(
    'SELECT id FROM sense_dashboards WHERE project_id = ? AND is_auto = 1',
    [projectId]
  );
  if (existing.rows.length > 0) return existing.rows[0].id as string;

  // Load tables + columns + sample data
  const tables = await query(
    `SELECT st.*, json_group_array(json_object(
       'name', sc.name, 'display_name', sc.display_name,
       'data_type', sc.data_type, 'description', sc.description,
       'is_primary_key', sc.is_primary_key
     )) as columns
     FROM sense_tables st
     JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.connector_id = ?
     GROUP BY st.id`,
    [connectorId]
  );

  const relationships = await query(
    `SELECT st1.name as from_table, sc1.name as from_col,
            st2.name as to_table, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_tables st1 ON st1.id = sr.from_table_id
     JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
     JOIN sense_tables st2 ON st2.id = sr.to_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.project_id = ?`,
    [projectId]
  );

  // Get 5 sample rows per table
  const sampleData: Record<string, unknown[]> = {};
  for (const t of tables.rows as any[]) {
    const samples = await query(
      'SELECT data FROM sense_records WHERE table_id = ? LIMIT 5',
      [t.id]
    );
    sampleData[t.name] = samples.rows.map((r: any) => JSON.parse(r.data));
  }

  // Get connector + project info
  const connector = await query('SELECT name FROM sense_connectors WHERE id = ?', [connectorId]);
  const project = await query('SELECT name FROM sense_projects WHERE id = ?', [projectId]);

  // Call Python AI service
  const res = await fetch(`${AI_SERVICE_URL}/sense/generate-dashboard`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_name: project.rows[0]?.name ?? 'Project',
      connector_name: connector.rows[0]?.name ?? 'Data Source',
      tables: (tables.rows as any[]).map((t) => ({
        ...t,
        columns: JSON.parse(t.columns),
      })),
      relationships: relationships.rows,
      sample_data: sampleData,
    }),
  });

  if (!res.ok) {
    console.warn('[sense-dashboard] AI generation failed:', await res.text());
    return null;
  }

  const spec = await res.json();

  // Create dashboard record
  const dashId = randomUUID();
  await query(
    `INSERT INTO sense_dashboards (id, project_id, user_id, name, description, status, is_auto)
     VALUES (?, ?, ?, ?, ?, 'published', 1)`,
    [dashId, projectId, userId, spec.dashboard_name ?? 'Auto Dashboard', spec.description ?? '']
  );

  // Create components
  for (const comp of spec.components ?? []) {
    await query(
      `INSERT INTO sense_dashboard_components
         (id, dashboard_id, project_id, type, title, config, prompt, x, y, w, h)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(), dashId, projectId,
        comp.type, comp.title,
        JSON.stringify(comp.config ?? {}),
        comp.prompt ?? '',
        comp.x ?? 0, comp.y ?? 0, comp.w ?? 4, comp.h ?? 3,
      ]
    );
  }

  console.log(`[sense-dashboard] ✅ Auto-generated dashboard ${dashId} with ${spec.components?.length ?? 0} components`);
  return dashId;
}
```

### 1.3 Trigger After Sync

In `sync-worker.ts`, after first successful sync:

```typescript
// After extraction completes:
const existingDash = await query(
  'SELECT id FROM sense_dashboards WHERE project_id = ? AND is_auto = 1',
  [projectId]
);
if (existingDash.rows.length === 0) {
  // First sync for this project — generate auto dashboard
  generateAutoDashboard(projectId, connectorId, payload.userId)
    .catch((e) => console.warn('[sense] auto-dashboard failed:', e.message));
}
```

---

## 2. Component Data Resolver

Each dashboard component needs real data to render. The resolver runs at display time.

**File:** `apps/api/src/services/sense/component-resolver.ts`

```typescript
export async function resolveComponentData(
  component: { type: string; config: Record<string, unknown> },
  projectId: string
): Promise<unknown> {
  const cfg = component.config;
  const tableId = await getTableIdByName(projectId, cfg.table_name as string);
  if (!tableId) return null;

  switch (component.type) {
    case 'kpi':
      return resolveKpi(tableId, cfg);
    case 'chart_line':
    case 'chart_area':
      return resolveTimeSeries(tableId, cfg);
    case 'chart_bar':
      return resolveGroupedBar(tableId, cfg);
    case 'chart_pie':
      return resolvePieDistribution(tableId, cfg);
    case 'table':
      return resolveTable(tableId, cfg);
    case 'insight':
    case 'summary':
      return resolveAIInsight(tableId, cfg, projectId);
    default:
      return null;
  }
}

async function resolveKpi(tableId: string, cfg: Record<string, unknown>) {
  const col = cfg.column as string;
  const agg = cfg.aggregation as string || 'count';

  let sql: string;
  let params: unknown[];

  if (agg === 'count') {
    sql = 'SELECT COUNT(*) as value FROM sense_records WHERE table_id = ?';
    params = [tableId];
  } else {
    // Aggregate a numeric column from JSON data
    sql = `SELECT ${aggFn(agg)}(CAST(json_extract(data, '$."${col}"') AS REAL)) as value
           FROM sense_records WHERE table_id = ?`;
    params = [tableId];
  }

  if (cfg.filter) {
    // Apply filters: json_extract(data, '$.stage') = 'Closed Won'
    for (const [key, val] of Object.entries(cfg.filter as Record<string, unknown>)) {
      sql += ` AND json_extract(data, '$.${key}') = ?`;
      params.push(val);
    }
  }

  const result = await query(sql, params);
  const value = (result.rows[0] as any)?.value ?? 0;
  return { value, formatted: formatValue(value, agg) };
}

async function resolveTimeSeries(tableId: string, cfg: Record<string, unknown>) {
  const dateCol = cfg.date_col as string;
  const valueCol = cfg.column as string;
  const agg = cfg.aggregation as string || 'count';

  // Group by date (day or month based on data density)
  const sql = `
    SELECT
      substr(json_extract(data, '$.${dateCol}'), 1, 10) as date,
      ${agg === 'count'
        ? 'COUNT(*) as value'
        : `${aggFn(agg)}(CAST(json_extract(data, '$.${valueCol}') AS REAL)) as value`}
    FROM sense_records
    WHERE table_id = ? AND json_extract(data, '$.${dateCol}') IS NOT NULL
    GROUP BY substr(json_extract(data, '$.${dateCol}'), 1, 10)
    ORDER BY date ASC
    LIMIT 90
  `;
  const result = await query(sql, [tableId]);
  return { data: result.rows };
}

async function resolveGroupedBar(tableId: string, cfg: Record<string, unknown>) {
  const groupBy = cfg.group_by as string;
  const valueCol = cfg.column as string;
  const agg = cfg.aggregation as string || 'count';
  const limit = (cfg.limit as number) || 10;

  const sql = `
    SELECT
      json_extract(data, '$.${groupBy}') as label,
      ${agg === 'count'
        ? 'COUNT(*) as value'
        : `${aggFn(agg)}(CAST(json_extract(data, '$.${valueCol}') AS REAL)) as value`}
    FROM sense_records
    WHERE table_id = ? AND json_extract(data, '$.${groupBy}') IS NOT NULL
    GROUP BY json_extract(data, '$.${groupBy}')
    ORDER BY value DESC
    LIMIT ?
  `;
  const result = await query(sql, [tableId, limit]);
  return { data: result.rows };
}

async function resolveTable(tableId: string, cfg: Record<string, unknown>) {
  const limit = (cfg.limit as number) || 20;
  const offset = (cfg.offset as number) || 0;
  const columns = cfg.columns as string[] | undefined;

  const result = await query(
    'SELECT data FROM sense_records WHERE table_id = ? LIMIT ? OFFSET ?',
    [tableId, limit, offset]
  );

  const rows = result.rows.map((r: any) => {
    const row = JSON.parse(r.data);
    if (columns?.length) {
      return Object.fromEntries(columns.map((c) => [c, row[c]]));
    }
    return row;
  });

  const count = await query('SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?', [tableId]);
  return { rows, total: (count.rows[0] as any).n };
}

async function resolveAIInsight(tableId: string, cfg: Record<string, unknown>, projectId: string) {
  // Get stats to pass to AI
  const count = await query('SELECT COUNT(*) as n FROM sense_records WHERE table_id = ?', [tableId]);
  const sample = await query('SELECT data FROM sense_records WHERE table_id = ? LIMIT 5', [tableId]);
  const sampleRows = sample.rows.map((r: any) => JSON.parse(r.data));

  const res = await fetch(`${AI_SERVICE_URL}/sense/generate-insight`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: cfg.prompt,
      record_count: (count.rows[0] as any).n,
      sample_records: sampleRows,
    }),
  });
  const data = await res.json();
  return { text: data.insight };
}

function aggFn(agg: string): string {
  return { sum: 'SUM', avg: 'AVG', max: 'MAX', min: 'MIN', count: 'COUNT' }[agg] ?? 'COUNT';
}
```

---

## 3. API Routes

```typescript
// GET /v1/sense/projects/:id/dashboards
// GET /v1/sense/projects/:id/dashboards/:dashId
// POST /v1/sense/projects/:id/dashboards
// DELETE /v1/sense/projects/:id/dashboards/:dashId

// GET component data at render time:
sense.get('/v1/sense/projects/:id/dashboards/:dashId/components/:compId/data', async (c) => {
  const { id, compId } = c.req.param();
  const comp = await getComponent(compId, id);
  if (!comp) return c.json({ error: 'Not found' }, 404);
  const data = await resolveComponentData(
    { type: comp.type, config: JSON.parse(comp.config || '{}') },
    id
  );
  return c.json({ data });
});

// POST /v1/sense/projects/:id/dashboards/:dashId/components
// PATCH /v1/sense/projects/:id/dashboards/:dashId/components/:compId
// DELETE /v1/sense/projects/:id/dashboards/:dashId/components/:compId

// POST /v1/sense/projects/:id/dashboards/generate
// Re-generate the auto dashboard (e.g., after adding a new connector)
sense.post('/v1/sense/projects/:id/dashboards/generate', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  // Delete existing auto dashboard
  await query('DELETE FROM sense_dashboards WHERE project_id = ? AND is_auto = 1', [id]);
  const firstConnector = await query(
    'SELECT id FROM sense_connectors WHERE project_id = ? LIMIT 1',
    [id]
  );
  if (!firstConnector.rows.length) return c.json({ error: 'No connector' }, 400);
  const dashId = await generateAutoDashboard(id, (firstConnector.rows[0] as any).id, user.id);
  return c.json({ dashboardId: dashId });
});
```

---

## 4. Dashboard Viewer / Builder UI

**`apps/web/src/app/(app)/sense/projects/[id]/dashboards/[dashId]/page.tsx`**

Same architecture as Pulse dashboard builder.

### Component Renderers

```tsx
function SenseDashboardComponent({ component, projectId }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const api = useApi();

  useEffect(() => {
    api.get(`/v1/sense/projects/${projectId}/dashboards/${component.dashboardId}/components/${component.id}/data`)
      .then(r => r.json())
      .then(d => setData(d.data))
      .finally(() => setLoading(false));
  }, [component.id]);

  if (loading) return <ComponentSkeleton />;

  switch (component.type) {
    case 'kpi':        return <KpiTile data={data} title={component.title} />;
    case 'chart_line': return <LineChartCard data={data} title={component.title} />;
    case 'chart_bar':  return <BarChartCard data={data} title={component.title} />;
    case 'chart_pie':  return <PieChartCard data={data} title={component.title} />;
    case 'chart_area': return <AreaChartCard data={data} title={component.title} />;
    case 'table':      return <DataTableCard data={data} title={component.title} config={component.config} />;
    case 'insight':    return <InsightCard data={data} title={component.title} />;
    case 'summary':    return <SummaryCard data={data} title={component.title} />;
    case 'divider':    return <DividerCard title={component.title} />;
    default:           return null;
  }
}
```

### KPI Tile
```tsx
function KpiTile({ data, title }: { data: { value: number; formatted: string }; title: string }) {
  return (
    <Card className="h-full">
      <CardContent className="flex flex-col justify-between h-full p-4">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className="text-3xl font-bold tabular-nums">{data?.formatted ?? data?.value ?? '—'}</p>
      </CardContent>
    </Card>
  );
}
```

### Add Component Palette

```tsx
const COMPONENT_TYPES = [
  { type: 'kpi',        icon: Hash,          label: 'KPI Tile',    w: 3, h: 2 },
  { type: 'chart_line', icon: TrendingUp,    label: 'Line Chart',  w: 6, h: 4 },
  { type: 'chart_bar',  icon: BarChart2,     label: 'Bar Chart',   w: 6, h: 4 },
  { type: 'chart_pie',  icon: PieChart,      label: 'Pie Chart',   w: 4, h: 4 },
  { type: 'chart_area', icon: Activity,      label: 'Area Chart',  w: 6, h: 4 },
  { type: 'table',      icon: Table2,        label: 'Data Table',  w: 12, h: 5 },
  { type: 'insight',    icon: Sparkles,      label: 'AI Insight',  w: 12, h: 2 },
  { type: 'divider',    icon: Minus,         label: 'Divider',     w: 12, h: 1 },
];
```

### Dashboard List (Dashboards tab)

```tsx
{dashboards.map((dash) => (
  <Link key={dash.id} href={`/sense/projects/${id}/dashboards/${dash.id}`}>
    <Card className="hover:border-primary/40 hover:shadow-md transition-all cursor-pointer group">
      <CardContent className="flex items-start justify-between p-4">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-semibold">{dash.name}</p>
            {dash.isAuto && (
              <Badge variant="outline" className="text-xs text-emerald-600 border-emerald-400">
                <Sparkles className="h-2.5 w-2.5 mr-1" />AI Generated
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {dash.componentCount} components · {new Date(dash.createdAt).toLocaleDateString()}
          </p>
        </div>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
      </CardContent>
    </Card>
  </Link>
))}
```

---

## 5. Phase 5 Completion Checklist

### AI Generation
- [ ] `POST /sense/generate-dashboard` Python endpoint returns valid dashboard spec
- [ ] Spec includes 8–12 components with correct type, config, and layout
- [ ] KPI tiles reference real columns (count, sum, avg)
- [ ] Time-series charts use detected `date_col`
- [ ] AI insight component includes a meaningful `prompt`
- [ ] Node.js `generateAutoDashboard()` creates dashboard + components in DB
- [ ] Auto-generation triggers after first sync (not on subsequent syncs)
- [ ] Manual re-generation available via `POST /dashboards/generate`

### Component Data Resolver
- [ ] `kpi` — COUNT and SUM/AVG work with JSON field extraction
- [ ] `chart_line` + `chart_area` — time-series grouping by date
- [ ] `chart_bar` — group_by aggregation with ORDER BY value DESC
- [ ] `chart_pie` — distribution data (label + value)
- [ ] `table` — paginated rows with optional column filter
- [ ] `insight` / `summary` — calls AI service with record context
- [ ] Resolver handles missing table gracefully (returns null)

### Dashboard Builder UI
- [ ] Dashboard list page with "AI Generated" badge
- [ ] Click dashboard → viewer/builder page loads
- [ ] Each component fetches its own data from resolver endpoint
- [ ] Loading skeleton while data loads
- [ ] KPI, line, bar, pie, area, table, insight all render correctly
- [ ] "Add Component" button opens palette → configure → adds component
- [ ] Edit/delete existing components
- [ ] Components re-fetch data on mount
- [ ] Empty state: "No dashboards yet — sync data to auto-generate"
