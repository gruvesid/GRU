# Sense — Overview & Architecture

**Module:** Sense
**Product:** Gruveon
**Created:** 2026-03-22
**Status:** Planning

---

## What is Sense?

Sense is Gruveon's universal data intelligence layer. It connects to any external data system — databases, APIs, SaaS tools, spreadsheets, file uploads — extracts and stores the data, automatically understands the schema and relationships, and instantly generates AI-powered dashboards that give you a **sense** of your data.

Where **Pulse** monitors email signals for client health, **Sense** goes broader: it ingests structured data from any source and helps you understand it through AI-generated dashboards, natural language chat, and relationship intelligence.

---

## Core Capabilities

| Capability | Description |
|---|---|
| **Universal Connectors** | Connect CSV, REST API, PostgreSQL, Salesforce, Google Sheets, HubSpot, Airtable, Notion, GitHub, Stripe, and more |
| **Schema Discovery** | Automatically introspects tables, columns, types, and cardinality |
| **Relationship Detection** | AI detects foreign keys, naming patterns, and cross-table joins |
| **Data Storage** | All records stored in SQLite (indexed) + Qdrant (vector) |
| **Auto-Sync** | Configurable schedule: manual, 15 min, hourly, daily, weekly |
| **Auto Dashboard** | After first sync, AI generates a default dashboard with KPIs, charts, and tables |
| **Dashboard Builder** | Drag-and-configure components: KPI, chart, table, insight, text |
| **AI Chat (Ask)** | RAG over your extracted data — ask questions in natural language |
| **Relationship Map** | Visual entity-relationship diagram with cross-table drill-down |

---

## How It Differs from Pulse

| | Pulse | Sense |
|---|---|---|
| **Data source** | Email inboxes only | Any structured data system |
| **Data type** | Unstructured email text | Structured tables / records |
| **Signal model** | LLM signal extraction (escalation, risk) | Schema-aware record indexing |
| **Dashboard** | Email signal dashboards | Data intelligence dashboards |
| **Chat** | Ask about client signals | Ask about your data |
| **Primary use** | Client health monitoring | Data understanding & exploration |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Web (Next.js)                              │
│  /sense          /sense/projects/[id]       /sense/projects/[id]/   │
│  Project list    Project detail             dashboards/[dashId]     │
└─────────────────────────┬───────────────────────────────────────────┘
                          │ HTTP/REST
┌─────────────────────────▼───────────────────────────────────────────┐
│                    API Gateway (Hono)                                │
│  /v1/sense/projects      CRUD + stats                               │
│  /v1/sense/projects/:id/connectors    Connect data sources          │
│  /v1/sense/projects/:id/tables        Schema browser                │
│  /v1/sense/projects/:id/records       Record queries                │
│  /v1/sense/projects/:id/sync          Manual trigger + log          │
│  /v1/sense/projects/:id/dashboards    Dashboard CRUD                │
│  /v1/sense/projects/:id/chat          RAG chat                      │
│  /v1/sense/relationships              Cross-table relationships      │
└───────────┬─────────────────────┬───────────────────────────────────┘
            │                     │
┌───────────▼──────┐   ┌──────────▼──────────────────────────────────┐
│   SQLite DB      │   │           Python AI Service (FastAPI)        │
│  sense_projects  │   │  /sense/analyze-schema                       │
│  sense_connectors│   │  /sense/detect-relationships                 │
│  sense_tables    │   │  /sense/generate-dashboard                   │
│  sense_columns   │   │  /sense/chat                                 │
│  sense_records   │   │  /sense/summarize-table                      │
│  sense_sync_log  │   └──────────┬──────────────────────────────────┘
│  sense_dashboards│              │
│  sense_dash_comp │   ┌──────────▼──────────┐   ┌──────────────────┐
│  sense_relations │   │    Qdrant Vector DB  │   │  BullMQ / Redis  │
└──────────────────┘   │  sense_{id}_records  │   │  sense-sync queue│
                        └─────────────────────┘   └──────────────────┘
```

---

## Data Flow

```
External Source
     │
     ▼  (Phase 2: Connector Engine)
Schema Discovery → sense_tables + sense_columns
     │
     ▼  (Phase 2: Data Extraction)
Raw Records → sense_records (SQLite JSON rows)
     │
     ├──► (Phase 3: AI Schema Intelligence)
     │         Relationship Detection → sense_relationships
     │         AI Descriptions → table/column metadata
     │
     ├──► (Phase 3: Vector Indexing)
     │         Records → Qdrant (per-project collection)
     │
     └──► (Phase 5: Auto Dashboard)
               AI Dashboard Spec → sense_dashboards + sense_dashboard_components
```

---

## Phase Roadmap

| Phase | Name | Key Output | Est. Complexity |
|---|---|---|---|
| **1** | Foundation | DB schema, API CRUD, web shell | Medium |
| **2** | Connector Engine | Schema discovery, data extraction, CSV/REST/SF | High |
| **3** | AI Schema Intelligence | Relationship detection, vector indexing | High |
| **4** | Sync Engine | BullMQ scheduler, incremental sync, sync log UI | Medium |
| **5** | Auto Dashboard Generation | AI-generated dashboards, dashboard builder | High |
| **6** | AI Chat (RAG) | Natural language queries over data | Medium |
| **7** | Relationship Intelligence | ER diagram, cross-table drill-down | Medium |
| **8** | Enterprise | PDF export, sharing, multi-connector joins | Medium |

---

## File Locations (when built)

### API Gateway
```
apps/api/src/routes/sense.ts              Main router
apps/api/src/services/sense/
  schema-discovery.ts                     Connector schema introspection
  data-extractor.ts                       Record extraction + storage
  sync-worker.ts                          BullMQ worker
  sync-queue.ts                           Queue management
  relationship-detector.ts               AI relationship detection
  vector-indexer.ts                       Qdrant indexing
  dashboard-generator.ts                  Auto-dashboard spec
  connectors/
    csv.ts                                CSV upload handler
    rest-api.ts                           Generic REST connector
    postgres.ts                           PostgreSQL connector
    salesforce.ts                         Reuse existing SF connector
    google-sheets.ts                      Reuse existing GSheets connector
```

### AI Service
```
apps/ai-service/app/api/sense_routes.py
apps/ai-service/app/services/sense_schema.py
apps/ai-service/app/services/sense_dashboard.py
apps/ai-service/app/services/sense_chat.py
```

### Web
```
apps/web/src/app/(app)/sense/
  page.tsx                                Project list (Command Center)
  projects/[id]/
    page.tsx                              Project detail (tabs)
    dashboards/
      page.tsx                            Dashboard list
      [dashId]/
        page.tsx                          Dashboard builder/viewer
```

---

## DB Table Summary

| Table | Purpose |
|---|---|
| `sense_projects` | Top-level project (name, description, owner) |
| `sense_connectors` | Connected data sources per project |
| `sense_tables` | Discovered tables/entities per connector |
| `sense_columns` | Column schema per table (name, type, description) |
| `sense_relationships` | Detected FK/join relationships between tables |
| `sense_records` | Extracted data rows (stored as JSON) |
| `sense_sync_log` | Per-sync run history (status, counts, errors) |
| `sense_dashboards` | Dashboards per project |
| `sense_dashboard_components` | Individual dashboard components |
| `sense_vector_index_log` | Tracking which records have been vector-indexed |

---

## Connector Types (Priority Order)

1. **CSV Upload** — immediate, no auth required
2. **REST API** — generic configurable HTTP connector
3. **Salesforce** — reuse existing `apps/api/src/services/connectors/salesforce.ts`
4. **Google Sheets** — reuse existing `apps/api/src/services/connectors/google-sheets.ts`
5. **PostgreSQL / MySQL** — connection string, full table access
6. **HubSpot** — CRM data
7. **Airtable** — no-code database
8. **GitHub** — reuse existing
9. **Notion** — reuse existing
10. **Stripe** — revenue/payment data

---

## Component Types (Dashboard)

| Type | Description |
|---|---|
| `kpi` | Single metric tile: value, label, trend arrow, color |
| `chart_line` | Time-series line chart |
| `chart_bar` | Category comparison bar chart |
| `chart_pie` | Distribution donut/pie chart |
| `chart_area` | Area chart (cumulative trends) |
| `table` | Paginated data table with sortable columns |
| `insight` | AI-generated narrative text about the data |
| `summary` | Key stats paragraph generated by AI |
| `divider` | Section separator with optional label |

---

## Naming Conventions

- Route prefix: `/v1/sense/`
- DB tables: `sense_*`
- Qdrant collections: `sense_{projectId_short}` (e.g., `sense_a1b2c3d4`)
- BullMQ queue: `sense-sync`
- Worker file: `sense-sync-worker.ts`
- Python router prefix: `/sense`
- Web routes: `/sense`, `/sense/projects/[id]`, `/sense/projects/[id]/dashboards/[dashId]`
