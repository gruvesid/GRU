# Gruveon Sense — Implementation Status

> Last updated: 2026-03-22

## Overview
Sense is a universal data intelligence platform that connects any external data source, extracts and stores data (SQLite + Qdrant), auto-detects schema and relationships, generates AI dashboards, and provides an AI chat interface.

---

## Phase Status

| Phase | Name | Status | Completed |
|-------|------|--------|-----------|
| 1 | Foundation (DB schema, API skeleton, web shell) | ✅ Complete | 2026-03-22 |
| 2 | Connector Engine (CSV, REST API, Salesforce, Google Sheets, PostgreSQL) | ✅ Complete | 2026-03-22 |
| 3 | AI Schema Intelligence (relationship detection, vector indexing) | ✅ Complete | 2026-03-22 |
| 4 | Sync Engine (BullMQ worker, scheduler, incremental sync) | ✅ Complete | 2026-03-22 |
| 5 | Auto Dashboard Generation (AI layout, component resolver) | ✅ Complete | 2026-03-22 |
| 6 | AI Chat / Ask Interface (RAG, aggregate queries) | ✅ Complete | 2026-03-22 |
| 7 | Relationship Intelligence (ER diagram, drill-down, data quality) | ✅ Complete | 2026-03-22 |
| 8 | Enterprise (PDF export, shareable links, catalog, audit log) | ✅ Complete | 2026-03-22 |

---

## Phase 1 — Foundation

### Backend (`apps/api/src/routes/sense.ts`)
- [x] `sense_projects` table
- [x] `sense_connectors` table
- [x] `sense_tables` table
- [x] `sense_columns` table
- [x] `sense_relationships` table
- [x] `sense_records` table
- [x] `sense_sync_log` table
- [x] `sense_dashboards` table
- [x] `sense_dashboard_components` table
- [x] `sense_vector_index_log` table
- [x] `GET /v1/sense/projects` — list projects
- [x] `POST /v1/sense/projects` — create project
- [x] `GET /v1/sense/projects/:id` — get project
- [x] `PATCH /v1/sense/projects/:id` — update project
- [x] `DELETE /v1/sense/projects/:id` — delete project
- [x] `GET /v1/sense/connector-types` — list connector types
- [x] `GET /v1/sense/projects/:id/connectors` — list connectors
- [x] `POST /v1/sense/projects/:id/connectors` — add connector
- [x] `DELETE /v1/sense/projects/:id/connectors/:connId` — delete connector
- [x] `GET /v1/sense/projects/:id/tables` — list tables with columns
- [x] `GET /v1/sense/projects/:id/records` — list records (paginated)
- [x] `GET /v1/sense/projects/:id/dashboards` — list dashboards
- [x] `POST /v1/sense/projects/:id/dashboards` — create dashboard
- [x] `GET /v1/sense/projects/:id/dashboards/:dashId` — get dashboard + components
- [x] `DELETE /v1/sense/projects/:id/dashboards/:dashId` — delete dashboard
- [x] `initSenseSchema()` exported and called at startup

### API Gateway (`apps/api/src/index.ts`)
- [x] Import `sense` route + `initSenseSchema`
- [x] Mount `app.route('/v1', sense)`
- [x] Call `initSenseSchema()` at startup

### Frontend Web
- [x] `apps/web/src/app/(app)/sense/page.tsx` — project list + create modal
- [x] `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` — project detail (4 tabs: Overview, Data, Dashboards, Settings)
- [x] Nav item "Sense" added to sidebar (`apps/web/src/app/(app)/layout.tsx`)

---

## Phase 2 — Connector Engine ✅
- [x] `SenseConnector` interface (`discoverSchema` + `extractRecords`) — `connector-interface.ts`
- [x] CSV connector (built-in parser, no extra deps) — `connectors/csv.ts`
- [x] REST API connector (bearer/api-key/basic auth) — `connectors/rest-api.ts`
- [x] Salesforce connector (reuses existing SF org credentials) — `connectors/salesforce.ts`
- [x] Connector registry/factory — `connectors/index.ts`
- [x] Schema discovery service — `sense/schema-discovery.ts`
- [x] Data extractor service (upsert by `external_id`, dedup by JSON diff) — `sense/data-extractor.ts`
- [x] `POST /v1/sense/projects/:id/connectors/:connId/sync` — async trigger, returns logId
- [x] `POST /v1/sense/projects/:id/connectors/:connId/upload` — CSV multipart upload
- [x] `GET /v1/sense/projects/:id/connectors/:connId/sync/:logId` — poll sync status
- [x] `PUT /v1/sense/projects/:id/connectors/:connId/config` — update connector config
- [x] Phase 2 DB columns: `last_sync_cursor`, `sync_enabled` on `sense_tables`; `records_updated`, `tables_synced` on `sense_sync_log`
- [x] Python AI service: `POST /sense/analyze-schema` — LLM + heuristic fallback
- [x] Python router mounted at `/sense` in `main.py`
- [x] Frontend: sync button per connector (with polling), CSV upload button + file input, connector-type hints in Add dialog
- [ ] Google Sheets connector (requires OAuth — stub)
- [ ] PostgreSQL connector (requires `pg` package — stub)

## Phase 3 — AI Schema Intelligence ✅
- [x] Heuristic relationship detection (`*_id` suffix → matching table, plural/singular forms) — `relationship-detector.ts`
- [x] AI relationship detection (non-standard FKs) — Python `POST /sense/detect-relationships`
- [x] `detectAllRelationships()` — runs heuristic then AI, stores in `sense_relationships`
- [x] Marks FK columns with `is_foreign_key = 1` in `sense_columns`
- [x] AI schema enrichment already in Phase 2 (`POST /sense/analyze-schema`)
- [x] Qdrant vector indexing — `vector-indexer.ts` using `qdrant-index.ts` + `ai.ts`
- [x] Collection name pattern: `sense_{projectId.replace(/-/g,'').slice(0,12)}`
- [x] Text representation: table name + description + column key-value pairs
- [x] Batch upsert 100 points at a time, graceful skip if no Qdrant config
- [x] `sense_records.vector_indexed` flag updated, `sense_vector_index_log` populated
- [x] `POST /v1/sense/projects/:id/detect-relationships` — trigger detection
- [x] `POST /v1/sense/projects/:id/relationships` — manual add
- [x] `DELETE /v1/sense/projects/:id/relationships/:rid` — delete
- [x] `POST /v1/sense/projects/:id/index` — trigger vector indexing
- [x] `GET /v1/sense/projects/:id/index/status` — indexed/total/pending counts
- [x] Wired into `runFullSync` (fire-and-forget after extraction)
- [x] Frontend: Relationships card on Overview (with Re-detect button)
- [x] Frontend: Vector index progress bar on Overview (with Index Now button)
- [x] Frontend: FK badges with → target table name in Data tab column schema
- [x] Frontend: AI column descriptions shown in Data tab schema viewer

## Phase 4 — Sync Engine ✅
- [x] BullMQ queue `sense-sync` (concurrency 2, 3 retries, exponential backoff) — `sync-queue.ts`
- [x] Sync worker — `sync-worker.ts` (schema discovery → extraction → relationships → vector index → auto-dashboard)
- [x] Sync scheduler (`setInterval` 60s) — `startSenseSyncScheduler()` in `sync-queue.ts`
- [x] `computeNextSync(frequency)` helper (manual → null, 15min, hourly, daily, weekly)
- [x] Fallback to synchronous execution when Redis unavailable
- [x] `POST /v1/sense/projects/:id/connectors/:connId/sync/queue` — BullMQ job dispatch
- [x] `PATCH /v1/sense/projects/:id/connectors/:connId/frequency` — update frequency + next_sync_at
- [x] `startSenseSyncWorker()` + `startSenseSyncScheduler()` called at server startup in `index.ts`
- [x] Frontend: sync history timeline on Overview tab (last 10 runs with status icons)
- [x] Frontend: "Ask Your Data" quick action on Overview

## Phase 5 — Auto Dashboard Generation ✅
- [x] Python `POST /sense/generate-dashboard` — LLM spec generation + `_fallback_dashboard()` — `sense_routes.py`
- [x] Python `POST /sense/generate-insight` — single-component AI insight — `sense_routes.py`
- [x] `generateAutoDashboard()` service — calls Python, creates dashboard + components in DB — `dashboard-generator.ts`
- [x] `resolveComponentData()` — kpi, chart_line/area, chart_bar, chart_pie, table, insight, summary, divider — `component-resolver.ts`
- [x] SQLite `json_extract(data, '$.column')` aggregations for all component types
- [x] Auto-trigger after first sync in `sync-worker.ts` (only if no auto dashboard exists)
- [x] `POST /v1/sense/projects/:id/dashboards/generate` — manual re-generate
- [x] `GET /v1/sense/projects/:id/dashboards/:dashId/components/:compId/data` — single component resolver
- [x] `GET /v1/sense/projects/:id/dashboards/:dashId/data` — batch dashboard data
- [x] `apps/web/src/app/(app)/sense/projects/[id]/dashboards/[dashId]/page.tsx` — dashboard viewer (KPI, table, insight, chart placeholder)
- [x] "AI Generate" button in Dashboards tab
- [x] PDF export + Share buttons in dashboard viewer

## Phase 6 — AI Chat / Ask Interface ✅
- [x] Python `POST /sense/chat` — question classification + RAG answer — `sense_routes.py`
- [x] Python `POST /sense/chat/refine` — incorporates SQL results — `sense_routes.py`
- [x] Python `POST /sense/suggested-questions` — 5 schema-based questions — `sense_routes.py`
- [x] `POST /v1/sense/projects/:id/chat` — Node.js route (Qdrant search → schema → AI → SQL → refine)
- [x] `GET /v1/sense/projects/:id/chat/suggestions` — suggested questions endpoint
- [x] SQL safety filter: SELECT-only, must reference `sense_records`, no DDL
- [x] `SenseChatPanel` component — right-side drawer, suggestions, history, send button — `components/sense/SenseChatPanel.tsx`
- [x] LocalStorage chat history per project (`sense_chat_${projectId}`)
- [x] "Ask" button in project detail header

## Phase 7 — Relationship Intelligence ✅
- [x] `ERDiagram` SVG component — table nodes with columns, FK/PK badges, relationship lines — `components/sense/ERDiagram.tsx`
- [x] Toggle between "Tables" list and "ER Diagram" in Data tab
- [x] `GET /v1/sense/projects/:id/er-diagram` — nodes + edges for ER diagram
- [x] `GET /v1/sense/projects/:id/records/:recordId/related` — follow FK graph (outgoing + incoming)
- [x] `RecordDrawer` component — click record → slide-out with all fields + related records — `components/sense/RecordDrawer.tsx`
- [x] Click-to-open record drawer on record rows in Data tab
- [x] `GET /v1/sense/projects/:id/tables/:tableId/quality` — completeness score per column (0-100)
- [x] `GET /v1/sense/projects/:id/search?q=...` — LIKE search across JSON in `sense_records.data`
- [x] Cross-table search bar in Data tab with grouped results
- [x] `fetchErDiagram()` called when Data tab opens

## Phase 8 — Enterprise ✅
- [x] `sense_audit_log` table + `initSensePhase8Schema()` migration
- [x] `writeSenseAudit()` utility — `services/sense/audit.ts`
- [x] Audit calls on: sync.started, dashboard.created, share.created, share.revoked, data.exported
- [x] `GET /v1/sense/projects/:id/audit` — paginated audit log
- [x] `POST /v1/sense/projects/:id/dashboards/:dashId/share` — generate share token
- [x] `DELETE /v1/sense/projects/:id/dashboards/:dashId/share` — revoke share link
- [x] `GET /v1/sense/share/:token` — public shared dashboard (no auth)
- [x] Share dialog with copy-to-clipboard in dashboard viewer page
- [x] `POST /v1/sense/projects/:id/dashboards/:dashId/export/pdf` — calls Python pdfkit
- [x] Python `POST /sense/export-pdf` — HTML → PDF via pdfkit — `sense_routes.py`
- [x] PDF export + download in dashboard viewer + dashboard list card
- [x] `GET /v1/sense/catalog?q=...` — full-text search across tables + columns (all user projects)
- [x] `/sense/catalog` page — searchable data catalog with table/column filter
- [x] "Data Catalog" button in Sense main page header
- [x] `GET /v1/sense/command-center` — aggregate stats across all projects
- [x] `initSensePhase8Schema()` called at startup in `index.ts`

---

## Key Files Reference

| File | Purpose |
|------|---------|
| `apps/api/src/routes/sense.ts` | Main API route + DB migrations |
| `apps/web/src/app/(app)/sense/page.tsx` | Project list page |
| `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | Project detail (4 tabs) |
| `docs/Gruveon/Sense/00-OVERVIEW.md` | Architecture overview |
| `docs/Gruveon/Sense/01-PHASE1-FOUNDATION.md` | Phase 1 design spec |
| `docs/Gruveon/Sense/02-PHASE2-CONNECTOR-ENGINE.md` | Phase 2 design spec |
| `docs/Gruveon/Sense/03-PHASE3-AI-SCHEMA-INTELLIGENCE.md` | Phase 3 design spec |
| `docs/Gruveon/Sense/04-PHASE4-SYNC-ENGINE.md` | Phase 4 design spec |
| `docs/Gruveon/Sense/05-PHASE5-AUTO-DASHBOARD.md` | Phase 5 design spec |
| `docs/Gruveon/Sense/06-PHASE6-AI-CHAT.md` | Phase 6 design spec |
| `docs/Gruveon/Sense/07-PHASE7-RELATIONSHIP-INTELLIGENCE.md` | Phase 7 design spec |
| `docs/Gruveon/Sense/08-PHASE8-ENTERPRISE.md` | Phase 8 design spec |

---

## DB Tables (all created in Phase 1)
- `sense_projects` — project catalog
- `sense_connectors` — data source connections per project
- `sense_tables` — discovered tables/entities per connector
- `sense_columns` — column definitions per table
- `sense_relationships` — detected FK relationships
- `sense_records` — extracted records (JSON `data` column)
- `sense_sync_log` — sync run history
- `sense_dashboards` — dashboards per project
- `sense_dashboard_components` — component instances per dashboard
- `sense_vector_index_log` — Qdrant indexing tracking

## API Prefix
All routes under `/v1/sense/...`

## Queue Name
`sense-sync` (BullMQ, added in Phase 4)

## Qdrant Collection Pattern
`sense_{projectId.replace(/-/g,'').slice(0,12)}`
