# Sense — Phase 1: Foundation

**Phase:** 1 of 8
**Name:** Foundation — DB Schema, API Skeleton, Web Shell
**Status:** Planned
**Depends on:** Nothing (greenfield)

---

## Goal

Establish the complete database schema, API CRUD skeleton, and web shell for the Sense module. By the end of Phase 1, a user can create a Sense project, see it listed on `/sense`, and navigate to its detail page — even though no data has been extracted yet.

No connector logic, no AI, no sync — just the structural foundation that every later phase builds on.

---

## Deliverables

- [ ] All 10 DB tables created with indexes
- [ ] API routes: full CRUD for projects, connectors list/create/delete
- [ ] Route mounted in `apps/api/src/index.ts`
- [ ] Web: `/sense` list page with create project dialog
- [ ] Web: `/sense/projects/[id]` detail page with 4 tabs (Overview, Data, Dashboards, Settings)
- [ ] Web: sidebar/nav link to Sense

---

## 1. Database Schema

**File:** `apps/api/src/routes/sense.ts` (inline migration on startup) or `apps/api/src/services/database.ts` init block.

Run all `CREATE TABLE IF NOT EXISTS` statements at server startup, wrapped in try/catch.

```sql
-- ── Projects ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_projects (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id     TEXT NOT NULL,
  org_id      TEXT,
  name        TEXT NOT NULL,
  description TEXT,
  icon        TEXT,             -- emoji or icon name
  status      TEXT DEFAULT 'active',  -- active | paused | archived
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_projects_user ON sense_projects(user_id);
CREATE INDEX IF NOT EXISTS idx_sense_projects_org  ON sense_projects(org_id);

-- ── Connectors (data sources per project) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_connectors (
  id                   TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id           TEXT NOT NULL,
  user_id              TEXT NOT NULL,
  name                 TEXT NOT NULL,           -- user-given name e.g. "Production DB"
  connector_type       TEXT NOT NULL,           -- csv | rest_api | postgres | salesforce | google_sheets | hubspot | airtable | github | notion | stripe
  config               TEXT NOT NULL DEFAULT '{}',  -- JSON: endpoint, auth, headers, etc.
  credential_id        TEXT,                    -- optional: links to encrypted credentials store
  status               TEXT DEFAULT 'connected',    -- connected | error | syncing | paused
  last_synced_at       TEXT,
  next_sync_at         TEXT,
  sync_frequency       TEXT DEFAULT 'manual',   -- manual | 15min | hourly | daily | weekly
  record_count         INTEGER DEFAULT 0,       -- total rows extracted
  error_message        TEXT,
  created_at           TEXT DEFAULT (datetime('now')),
  updated_at           TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_connectors_project ON sense_connectors(project_id);
CREATE INDEX IF NOT EXISTS idx_sense_connectors_user    ON sense_connectors(user_id);

-- ── Tables (schema entities discovered per connector) ────────────────────────
CREATE TABLE IF NOT EXISTS sense_tables (
  id               TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  connector_id     TEXT NOT NULL,
  project_id       TEXT NOT NULL,
  name             TEXT NOT NULL,           -- raw table/endpoint/sheet name
  display_name     TEXT,                    -- AI-generated friendly name
  description      TEXT,                   -- AI-generated description
  row_count        INTEGER DEFAULT 0,
  primary_key_col  TEXT,                   -- detected primary key column
  date_col         TEXT,                   -- detected date/timestamp column for time series
  sync_enabled     BOOLEAN DEFAULT 1,
  last_sync_cursor TEXT,                   -- watermark for incremental sync
  last_synced_at   TEXT,
  created_at       TEXT DEFAULT (datetime('now')),
  updated_at       TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_tables_connector ON sense_tables(connector_id);
CREATE INDEX IF NOT EXISTS idx_sense_tables_project   ON sense_tables(project_id);

-- ── Columns (per-table schema) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_columns (
  id               TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  table_id         TEXT NOT NULL,
  connector_id     TEXT NOT NULL,
  project_id       TEXT NOT NULL,
  name             TEXT NOT NULL,
  display_name     TEXT,
  data_type        TEXT,                   -- string | number | boolean | date | json | unknown
  sample_values    TEXT,                  -- JSON array of up to 5 sample values
  description      TEXT,                  -- AI-generated column description
  is_nullable      BOOLEAN DEFAULT 1,
  is_primary_key   BOOLEAN DEFAULT 0,
  is_foreign_key   BOOLEAN DEFAULT 0,
  cardinality      TEXT,                  -- high | medium | low (distinctness)
  sort_order       INTEGER DEFAULT 0,
  created_at       TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_columns_table   ON sense_columns(table_id);
CREATE INDEX IF NOT EXISTS idx_sense_columns_project ON sense_columns(project_id);

-- ── Relationships (detected FK links between tables) ────────────────────────
CREATE TABLE IF NOT EXISTS sense_relationships (
  id                   TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id           TEXT NOT NULL,
  from_table_id        TEXT NOT NULL,
  from_column_id       TEXT NOT NULL,
  to_table_id          TEXT NOT NULL,
  to_column_id         TEXT NOT NULL,
  relationship_type    TEXT DEFAULT 'many_to_one',  -- one_to_one | many_to_one | many_to_many
  confidence           REAL DEFAULT 1.0,            -- 0-1, 1 = explicit FK, <1 = AI-inferred
  detected_by          TEXT DEFAULT 'ai',           -- ai | explicit | user
  created_at           TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_relationships_project ON sense_relationships(project_id);

-- ── Records (extracted data rows, stored as JSON) ────────────────────────────
CREATE TABLE IF NOT EXISTS sense_records (
  id               TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id       TEXT NOT NULL,
  connector_id     TEXT NOT NULL,
  table_id         TEXT NOT NULL,
  external_id      TEXT,                   -- source system's own ID
  data             TEXT NOT NULL,          -- full row as JSON
  vector_indexed   BOOLEAN DEFAULT 0,      -- has been sent to Qdrant
  synced_at        TEXT DEFAULT (datetime('now')),
  created_at       TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_records_project   ON sense_records(project_id);
CREATE INDEX IF NOT EXISTS idx_sense_records_table     ON sense_records(table_id);
CREATE INDEX IF NOT EXISTS idx_sense_records_connector ON sense_records(connector_id);
CREATE INDEX IF NOT EXISTS idx_sense_records_external  ON sense_records(connector_id, table_id, external_id);

-- ── Sync Log (per sync run) ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_sync_log (
  id               TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id       TEXT NOT NULL,
  connector_id     TEXT NOT NULL,
  status           TEXT DEFAULT 'running',  -- running | success | error | partial
  tables_synced    INTEGER DEFAULT 0,
  records_added    INTEGER DEFAULT 0,
  records_updated  INTEGER DEFAULT 0,
  records_skipped  INTEGER DEFAULT 0,
  error_message    TEXT,
  started_at       TEXT DEFAULT (datetime('now')),
  completed_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_sense_sync_log_project   ON sense_sync_log(project_id);
CREATE INDEX IF NOT EXISTS idx_sense_sync_log_connector ON sense_sync_log(connector_id);

-- ── Dashboards ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_dashboards (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id  TEXT NOT NULL,
  user_id     TEXT NOT NULL,
  name        TEXT NOT NULL,
  description TEXT,
  status      TEXT DEFAULT 'draft',   -- draft | published
  is_auto     BOOLEAN DEFAULT 0,      -- 1 = AI-generated on first sync
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_dashboards_project ON sense_dashboards(project_id);

-- ── Dashboard Components ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_dashboard_components (
  id            TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  dashboard_id  TEXT NOT NULL,
  project_id    TEXT NOT NULL,
  type          TEXT NOT NULL,      -- kpi | chart_line | chart_bar | chart_pie | chart_area | table | insight | summary | divider
  title         TEXT,
  config        TEXT DEFAULT '{}', -- JSON: table_id, column, aggregation, chart_type, filters, etc.
  prompt        TEXT,              -- AI prompt used to generate the component
  x             INTEGER DEFAULT 0,
  y             INTEGER DEFAULT 0,
  w             INTEGER DEFAULT 4,
  h             INTEGER DEFAULT 3,
  sort_order    INTEGER DEFAULT 0,
  created_at    TEXT DEFAULT (datetime('now')),
  updated_at    TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sense_dash_comp_dashboard ON sense_dashboard_components(dashboard_id);
CREATE INDEX IF NOT EXISTS idx_sense_dash_comp_project   ON sense_dashboard_components(project_id);

-- ── Vector Index Log ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sense_vector_index_log (
  id           TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  project_id   TEXT NOT NULL,
  connector_id TEXT NOT NULL,
  table_id     TEXT NOT NULL,
  records_indexed INTEGER DEFAULT 0,
  collection   TEXT,               -- Qdrant collection name
  status       TEXT DEFAULT 'pending',  -- pending | running | done | error
  error        TEXT,
  started_at   TEXT DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sense_vector_log_project ON sense_vector_index_log(project_id);
```

---

## 2. API Routes (`apps/api/src/routes/sense.ts`)

### Route Structure

```typescript
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { query } from '../services/database';
import { randomUUID } from 'crypto';

const sense = new Hono();
sense.use('*', authMiddleware);

// ── DB Migration (run on startup) ──────────────────────────────────────────
export async function initSenseSchema(): Promise<void> {
  const migrations = [
    `CREATE TABLE IF NOT EXISTS sense_projects (...)`,
    `CREATE INDEX IF NOT EXISTS ...`,
    // ... all 10 tables
  ];
  for (const sql of migrations) {
    await query(sql, []).catch((e) =>
      console.warn('[sense] migration warning:', e.message)
    );
  }
  console.log('[sense] schema ready');
}
```

### Projects CRUD

```
GET    /v1/sense/projects               → list user's projects (with stats)
POST   /v1/sense/projects               → create project
GET    /v1/sense/projects/:id           → get project + connector count + record count
PATCH  /v1/sense/projects/:id           → update name/description/icon/status
DELETE /v1/sense/projects/:id           → delete project + all data
```

**GET /v1/sense/projects** response:
```json
{
  "projects": [
    {
      "id": "...",
      "name": "Sales Pipeline",
      "description": "Salesforce + HubSpot combined view",
      "icon": "📊",
      "status": "active",
      "connectorCount": 2,
      "tableCount": 8,
      "recordCount": 12450,
      "lastSyncedAt": "2026-03-22T10:00:00Z",
      "dashboardCount": 3,
      "createdAt": "2026-03-01T00:00:00Z"
    }
  ]
}
```

### Connectors (per-project)

```
GET    /v1/sense/projects/:id/connectors              → list connectors
POST   /v1/sense/projects/:id/connectors              → add connector
GET    /v1/sense/projects/:id/connectors/:cid         → get connector detail + tables
PATCH  /v1/sense/projects/:id/connectors/:cid         → update config/frequency/name
DELETE /v1/sense/projects/:id/connectors/:cid         → remove connector + its records
```

**POST /v1/sense/projects/:id/connectors** body:
```json
{
  "name": "Production Salesforce",
  "connector_type": "salesforce",
  "sync_frequency": "hourly",
  "config": {
    "connector_instance_id": "existing-sf-connector-id"
  }
}
```

### Connector Types (static lookup)

```
GET /v1/sense/connector-types    → list available connector types with metadata
```

Response:
```json
{
  "types": [
    {
      "id": "csv",
      "name": "CSV / Excel Upload",
      "description": "Upload a CSV or Excel file — schema auto-detected",
      "icon": "📄",
      "category": "file",
      "auth": "none",
      "supportsIncremental": false
    },
    {
      "id": "rest_api",
      "name": "REST API",
      "description": "Connect any HTTP/REST API with configurable endpoints",
      "icon": "🔌",
      "category": "api",
      "auth": "api_key | bearer | basic | oauth2",
      "supportsIncremental": true
    },
    {
      "id": "postgres",
      "name": "PostgreSQL",
      "description": "Full database access via connection string",
      "icon": "🐘",
      "category": "database",
      "auth": "connection_string",
      "supportsIncremental": true
    },
    {
      "id": "salesforce",
      "name": "Salesforce",
      "description": "Reuses existing Gruveon Salesforce connector",
      "icon": "☁️",
      "category": "crm",
      "auth": "oauth2",
      "supportsIncremental": true
    },
    {
      "id": "google_sheets",
      "name": "Google Sheets",
      "description": "Reuses existing Gruveon Google Sheets connector",
      "icon": "📊",
      "category": "storage",
      "auth": "oauth2",
      "supportsIncremental": false
    }
  ]
}
```

### Tables + Records (Phase 2 will populate)

```
GET /v1/sense/projects/:id/tables              → list tables (schema)
GET /v1/sense/projects/:id/tables/:tid         → table detail + columns + sample rows
GET /v1/sense/projects/:id/tables/:tid/records → paginated records (limit/offset/search)
GET /v1/sense/projects/:id/stats               → aggregate stats per project
```

### Sync (Phase 4 will implement worker)

```
POST /v1/sense/projects/:id/connectors/:cid/sync    → trigger manual sync
GET  /v1/sense/projects/:id/sync-log                → sync history
```

### Dashboards (Phase 5 will implement builder)

```
GET    /v1/sense/projects/:id/dashboards             → list dashboards
POST   /v1/sense/projects/:id/dashboards             → create blank dashboard
DELETE /v1/sense/projects/:id/dashboards/:did        → delete dashboard
GET    /v1/sense/projects/:id/dashboards/:did        → get with components
POST   /v1/sense/projects/:id/dashboards/:did/components        → add component
PATCH  /v1/sense/projects/:id/dashboards/:did/components/:cid   → update component
DELETE /v1/sense/projects/:id/dashboards/:did/components/:cid   → delete component
```

### Route Mounting

**`apps/api/src/index.ts`** — add:
```typescript
import senseRouter, { initSenseSchema } from './routes/sense';

// In startup:
await initSenseSchema();

// Mount:
app.route('/', senseRouter);
```

---

## 3. Web Shell

### `/sense` — Project List Page

**`apps/web/src/app/(app)/sense/page.tsx`**

Layout:
```
┌─────────────────────────────────────────────────────────┐
│  🔮 Sense                          [+ New Project]       │
│  Connect data. Understand it instantly.                  │
├─────────────────────────────────────────────────────────┤
│  [Search projects...]                                    │
│                                                          │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │
│  │ 📊 Sales     │ │ 🏷️ Support   │ │ + New        │    │
│  │ Pipeline     │ │ Analytics    │ │ Project      │    │
│  │ 2 connectors │ │ 1 connector  │ │              │    │
│  │ 12,450 rows  │ │ 4,200 rows   │ │              │    │
│  │ ● synced 1h  │ │ ● synced 3h  │ │              │    │
│  └──────────────┘ └──────────────┘ └──────────────┘    │
└─────────────────────────────────────────────────────────┘
```

**Create Project Dialog:**
- Name (required)
- Description (optional)
- Icon (emoji picker or leave default)

### `/sense/projects/[id]` — Project Detail

**`apps/web/src/app/(app)/sense/projects/[id]/page.tsx`**

Tabs:
1. **Overview** — stats summary, connector status cards, recent sync activity, quick charts (populated in Phase 5)
2. **Data** — table browser: list of discovered tables, click to see columns + sample records
3. **Dashboards** — list of dashboards, create new, open (populated in Phase 5)
4. **Settings** — rename project, connector config, sync frequency, delete project

**Overview tab skeleton:**
```
┌────────────────────────────────────────────────────────────┐
│  ← Sales Pipeline          [🔄 Sync Now] [💬 Ask]          │
├──────────────┬──────────────┬──────────────┬───────────────┤
│  Connectors  │    Tables    │   Records    │  Last Synced  │
│      2       │      8       │   12,450     │  1 hour ago   │
├──────────────┴──────────────┴──────────────┴───────────────┤
│  Connected Sources                                          │
│  ┌─────────────────────────────┐                           │
│  │ ☁️ Salesforce (Production)  │ ● Active  [Sync] [Edit]   │
│  │ 6 tables · 10,200 records   │ Last: 1h ago              │
│  └─────────────────────────────┘                           │
│  [+ Add Data Source]                                        │
├────────────────────────────────────────────────────────────┤
│  Recent Sync Activity                                       │
│  ✅ 2026-03-22 10:00  +245 records  (Salesforce)          │
│  ✅ 2026-03-22 09:00  +12 records   (Salesforce)           │
└────────────────────────────────────────────────────────────┘
```

**Data tab skeleton:**
```
┌────────────────────────────────────────────────────────────┐
│  Tables (8)                         [Search columns...]    │
│                                                            │
│  ▶ accounts          6 cols · 1,240 rows                  │
│  ▶ contacts          12 cols · 4,800 rows                 │
│  ▶ opportunities     18 cols · 540 rows                   │
│  ▶ activities        8 cols · 3,620 rows                  │
└────────────────────────────────────────────────────────────┘
```

(Clicking a table expands to show columns + sample data — Phase 2 populates this)

### Navigation

Add **Sense** to the app sidebar in `apps/web/src/app/(app)/layout.tsx`:
```tsx
{ href: '/sense', icon: Layers, label: 'Sense' }
```

---

## 4. State & API Hook Pattern

Use the existing `useApi` hook (same as Pulse):

```typescript
const api = useApi();

// Fetch projects
const res = await api.get('/v1/sense/projects');
const data = await res.json();

// Create project
await api.post('/v1/sense/projects', { name, description, icon });

// Add connector
await api.post(`/v1/sense/projects/${id}/connectors`, {
  name, connector_type, sync_frequency, config
});
```

---

## 5. Phase 1 Completion Checklist

### Backend
- [ ] `initSenseSchema()` runs all 10 `CREATE TABLE IF NOT EXISTS` statements on startup
- [ ] `GET /v1/sense/projects` returns projects with stats
- [ ] `POST /v1/sense/projects` creates project, returns `{id, name, ...}`
- [ ] `PATCH /v1/sense/projects/:id` updates name/description/status
- [ ] `DELETE /v1/sense/projects/:id` removes project record (data tables empty at this stage)
- [ ] `GET /v1/sense/connector-types` returns static list of 5+ connector types
- [ ] `POST /v1/sense/projects/:id/connectors` creates connector record (no sync yet)
- [ ] `GET /v1/sense/projects/:id/connectors` lists connectors with status
- [ ] `DELETE /v1/sense/projects/:id/connectors/:cid` removes connector record
- [ ] Route mounted in `index.ts`, schema init called at startup

### Frontend
- [ ] `/sense` page renders project list from API
- [ ] "New Project" dialog: name + description + icon → creates project → appears in list
- [ ] Project card shows: name, icon, connector count, record count, last sync
- [ ] Navigate to `/sense/projects/[id]` — detail page loads
- [ ] 4 tabs visible: Overview, Data, Dashboards, Settings
- [ ] Overview tab: shows connector cards with status badges
- [ ] "Add Data Source" button → connector type picker dialog → connector form → saves
- [ ] Settings tab: rename project, change description, delete project with confirmation
- [ ] Sidebar link to Sense works
- [ ] Loading states + empty states for all lists

---

## 6. Key Decisions for Phase 1

1. **One project = many connectors.** A project is the container. Each connector is a data source within it. This allows joining data from Salesforce + Google Sheets in one project.

2. **Config stored as JSON text.** `sense_connectors.config` is TEXT (JSON blob). Each connector type interprets it differently. This avoids needing a column per field.

3. **Records stored flat in `sense_records`.** The `data` column is a JSON string of the full row. This keeps the schema simple — queries use `json_extract()`. SQLite handles this well up to ~5M rows per project.

4. **No vector indexing yet.** Phase 3 adds Qdrant indexing. Phase 1 only stores raw records.

5. **Sync is a no-op in Phase 1.** The POST `/connectors/:cid/sync` endpoint exists but returns `{queued: false, message: "Sync engine not yet initialized"}`. Phase 4 wires the worker.

---

## Testing Phase 1

```python
import requests, os

BASE = "http://localhost:4001"
TOKEN = os.environ["TOKEN"]
H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

# Create project
resp = requests.post(f"{BASE}/v1/sense/projects", headers=H, json={
    "name": "Sales Intelligence",
    "description": "Salesforce + HubSpot combined view",
    "icon": "📊"
})
project_id = resp.json()["id"]
print("Project:", project_id)

# Add connector
resp2 = requests.post(f"{BASE}/v1/sense/projects/{project_id}/connectors", headers=H, json={
    "name": "Salesforce Prod",
    "connector_type": "salesforce",
    "sync_frequency": "hourly",
    "config": {}
})
print("Connector:", resp2.json())

# List projects
resp3 = requests.get(f"{BASE}/v1/sense/projects", headers=H)
print("Projects:", [p["name"] for p in resp3.json()["projects"]])

# List connector types
resp4 = requests.get(f"{BASE}/v1/sense/connector-types", headers=H)
print("Connector types:", [t["id"] for t in resp4.json()["types"]])
```
