# PhysIQ — Physical & Predictive AI: Phased Implementation Roadmap

> **Last Updated:** 2026-04-15
> **Author:** Engineering
> **Status:** **Phases 1–4 + 6–8 implemented (engineering MVP)** — Phase **5** remains split: **5A/5B** shipped earlier; full Vision bbox + textured floor-plan “wow” path is still product polish. Product sign-off still applies for packaging.
> **Audience:** Engineers, product leads, anyone sizing or sequencing PhysIQ work
> **Related Docs:** [01-PRD.md](./01-PRD.md) · [13-SCENARIO-IMPLEMENTATION-GUIDE.md](./13-SCENARIO-IMPLEMENTATION-GUIDE.md) · [14-TESTING-SCENARIOS.md](./14-TESTING-SCENARIOS.md) (incl. **Scenarios 31–34**) · [15-REAL-EXAMPLE-IMPLEMENTATION.md](./15-REAL-EXAMPLE-IMPLEMENTATION.md) · [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md) · [18-ONBOARDING-WIZARD-UX.md](./18-ONBOARDING-WIZARD-UX.md) · [19-3D-LAYOUT-AUTOGENERATION.md](./19-3D-LAYOUT-AUTOGENERATION.md)

### Implementation status (living)

| Phase | Status | Where it is documented / implemented |
|-------|--------|--------------------------------------|
| **1** — Bridge + project scope | ✅ Shipped | `17-SENSE-PHYSIQ-BRIDGE-DESIGN.md`; `physiq_sense_bridges`; `resolveProjectForUser()`; bridge CRUD + sync; demo seeders accept `project_id` |
| **2** — Readiness + auto-detect | ✅ Shipped | `readiness.ts`; `GET /v1/physiq/projects/:id/readiness`; **Sense → PhysIQ Setup** card (`ReadinessPanel.tsx`) on `/physiq` |
| **3** — Onboarding wizard | ✅ Shipped | Route `/physiq/setup/:projectId`, `GET/PATCH .../setup-state`, `GET .../setup-preview`, CTA on `/physiq`, empty-state setup CTA, and UX doc `18-ONBOARDING-WIZARD-UX.md` |
| **4** — 3D auto-layout | ✅ **Grid + tree shipped** | `grid_v1` + `tree_v1` via `POST …/autolayout` JSON body `mode` = `tree_v1` or `grid_v1`; same persistence + Cosmos preview as before; `pnpm physiq:layout-test` |
| **5** — Vision floor plan | ⚠️ **5A viewer + 5B diagram/OCR path shipped** | Full LLM bbox + ground texture + review UX per original Phase 5 spec — optional hardening |
| **6** — SSE streaming | ✅ **MVP shipped** | `GET /v1/physiq/sites/:siteId/stream` — `reading`, `anomaly`, `health_changed`, `state_changed`, `ping`; **asset detail** subscribes via `apiStream` |
| **7** — Custom / DB industry packs + rules | ✅ **MVP shipped** | `physiq_industry_packs` + `POST /v1/physiq/industry-packs`; merged `GET /v1/physiq/industry-packs`; `sense_asset_tags.detection_rules_json` + evaluators in `detectAssetAnomalies` |
| **8** — Utilisation & OEE | ✅ **MVP shipped** | `sense_asset_states`, `sense_asset_utilization`, `GET …/utilization`, `GET …/oee`; derivation + hourly buckets; UI on `/physiq/assets/:id` |

**Post-merge notes:** Keep **`pnpm physiq:accuracy`**, **`pnpm physiq:layout-test`**, and **Scenarios 31–34** (`14-TESTING-SCENARIOS.md`) green. **Scenario 34** is the UI walkthrough for Phases 4–8.

---

## 1. Vision

Any enterprise — a logistics hub, a chemical plant, a power station, a hospital lab — should be able to:

1. **Bring their data as-is** (JSON, relational DB, CSV) into a Sense project.
2. **Attach that project to PhysIQ** with a guided wizard; PhysIQ auto-detects compatibility, suggests column mappings, and confirms industry terminology.
3. **Watch their facility come alive** in a 3D scene that is either auto-generated from the data topology or extracted from a floor-plan PDF/image they upload via Vision.
4. **See faults as they happen** — a red pulse on the exact asset in the 3D view, streamed live over SSE/WebSocket, with the chart, anomaly detail, and agent answer one click away.
5. **Optimise capacity** — utilisation, OEE, throughput, idle time, and predictive maintenance all computed from the same readings that feed anomaly + health.

**Industry neutrality is a product requirement, not a label overlay.** A pharma cold-chain operator and a steel-rolling-mill engineer should both feel the product was built for them.

---

## 2. Current state — gaps vs vision

Original audit baseline: 2026-04-10. **Phase 1–2 (2026-04-13)** closed several structural gaps; see [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md) and [14-TESTING-SCENARIOS.md](./14-TESTING-SCENARIOS.md) **Scenario 31**.

| Gap | Blocks | Status (2026-04-13) | Notes |
|---|---|---|---|
| **Sense tables never reach PhysIQ** | Vision item 1 | ✅ **Closed** | `physiq_sense_bridges` + `sense-bridge.ts` sync; UI on `/physiq` |
| **Demo seeders ignore selected project** | Project scoping | ✅ **Closed** | `resolveProjectForUser()` + `body.project_id` on demo seeds |
| **No column mapping for Sense → readings** | Vision item 2 | ✅ **Closed (v1)** | Readiness suggests mapping; create-bridge form on **Sense → PhysIQ Setup** |
| **No project-level readiness** | Vision item 2 | ✅ **Closed** | `GET .../readiness` + checklist in UI |
| **Industry only manual** | Vision item 2 | ⚠️ **Partial** | Readiness **suggests** pack from column/table tokens; user still confirms / overrides |
| **3D layout is static demo content** | Vision item 3 | ⚠️ **Partial** | Starfield planets remain demo; **site** layout uses persisted coords in site UI + Cosmos **preview panel** (`?site=`). Full-scene plant mesh TBD. |
| **Vision module not wired to PhysIQ asset positions** | Vision item 3 | ⚠️ **Partial** | 5B diagram path + OCR heuristic; full multi-page bbox + texture ground plane TBD |
| **No real-time streaming (SSE/WebSocket)** | Vision item 4 | ✅ **Closed (v1)** | SSE site stream + asset UI consumer; control tower wide auto-refresh not global yet |
| **No utilisation / OEE / capacity tables** | Vision item 5 | ✅ **Closed (v1)** | Tables + GET + asset UI; OEE quality term needs mapped signal |
| **Single detection strategy (z-score)** per pack | Industry neutrality | ⚠️ **Partial** | Per-tag JSON rules + custom DB packs; no tenant UI rule builder |

---

## 3. Target architecture (end state)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              USER VALUE SURFACE                              │
│                                                                              │
│   3D Plant View       Control Tower       PhysIQ Agent       Utilization     │
│   (animated, live)    (auto-refresh)      (NL + SQL)         dashboard       │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │ live updates
                                   │ SSE /v1/physiq/sites/:id/stream
┌──────────────────────────────────┴──────────────────────────────────────────┐
│                       PHYSIQ INTELLIGENCE ENGINE                             │
│                                                                              │
│   Detect (z-score         Score (heuristic +         Utilize (OEE,           │
│   + rule-based +           feature-aggregate +        throughput, idle       │
│   threshold per pack)      per-pack rules)            time)                  │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
┌──────────────────────────────────┴──────────────────────────────────────────┐
│                         TIME-SERIES STORAGE                                  │
│   sense_asset_readings · sense_asset_anomalies · sense_asset_predictions     │
│   sense_asset_states · sense_asset_utilization (new)                         │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
┌──────────────────────────────────┴──────────────────────────────────────────┐
│                    SENSE → PHYSIQ BRIDGE (new)                               │
│                                                                              │
│   Column mapper     ·    Readiness check    ·    Sync engine (BullMQ)        │
│   (UI + API)             (compatibility)         (scheduled + on-demand)     │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
┌──────────────────────────────────┴──────────────────────────────────────────┐
│                              SENSE CORE                                      │
│   sense_projects · sense_connectors · sense_tables · sense_columns           │
│   sense_records (JSON per-row) · sense_sync_log · sense_sync_queue           │
│                                                                              │
│   Sources: CSV upload · Keka · Salesforce · Postgres/MySQL · JSON API · S3   │
└──────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                       3D LAYOUT PIPELINE (new)                               │
│                                                                              │
│   (A) Data-driven       (B) Vision-extracted         (C) Manual editor       │
│       auto-layout           (PDF/image → OCR →           (drag & drop        │
│       (grid/tree by         bounding boxes → asset       canvas on site      │
│       site/line/asset)      positions)                   detail page)        │
│                                                                              │
│   All three write to: sense_assets.position_json {x,y,z,rotation,scale}      │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Cross-cutting principles

Every phase MUST respect these.

| Principle | What it means in practice |
|---|---|
| **Multi-tenant safe** | Every query joins back to `sense_projects.user_id = ?`; no endpoint leaks cross-tenant data. |
| **Safe migrations** | New tables use `CREATE TABLE IF NOT EXISTS`; new columns use `ALTER TABLE … ADD COLUMN` wrapped in try/catch. Never rename/drop existing. |
| **New routes under `/v1/`** | Existing flat `/api/*` routes remain; all new PhysIQ endpoints go under `/v1/physiq/…`. |
| **Idempotent writes** | Seeds, syncs, and bridge ingests must be safe to re-run; use upserts keyed on stable external IDs. |
| **Graceful Redis fallback** | BullMQ workers must fall back to direct execution when Redis is unavailable (existing pattern in `apps/api/src/services/pulse/queue.ts`). |
| **Config JSON is append-only** | When adding new keys to `sense_projects.config`, never remove existing ones (`physiq_pack`, `orbit_agent_id`, `ask_button_enabled` already live there). |
| **No UI regressions** | Every phase ships with the existing E2E flow (Scenario 30) still passing. |

---

## 5. Phase-by-phase plan

Each phase is independently valuable and shippable. A phase can be paused and the product remains coherent; later phases layer on top.

---

### Phase 1 — Fix project scope + Sense→PhysIQ bridge (foundation)

**Status:** ✅ **Implemented** (2026-04-13) — see [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md).

**Goal:** Any Sense table with a timestamp and a numeric column can become a PhysIQ tag. Demo buttons respect the dropdown.

**Why it matters:** This closes the single biggest gap. Without this, PhysIQ is a closed demo; with this, it becomes a real analytics layer over user data.

**Scope — in:**
- Fix demo seeders so they use the `projectId` passed in the request body, not `ORDER BY created_at DESC`.
- New endpoint: `POST /v1/physiq/projects/:projectId/bridges` — creates a "bridge" that maps one Sense table's columns onto a PhysIQ asset's tags.
- New table `physiq_sense_bridges` — persisted mapping definitions.
- BullMQ worker `physiq-sense-sync` — periodically (or on-demand) reads new rows from the mapped Sense table and writes `sense_asset_readings`.
- CLI + API endpoint to trigger a one-shot sync for dev.

**Scope — out (original plan):**
- ~~No UI~~ — **Delivered early:** minimal UI ships with Phase 2 (`ReadinessPanel` bridge form on `/physiq`). Full **7-step wizard** remains Phase 3.
- ~~No auto-detection~~ — Phase 2 delivers readiness + mapping **suggest**; wizard polish is Phase 3.

**Schema changes:**

```sql
CREATE TABLE IF NOT EXISTS physiq_sense_bridges (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  sense_table_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  asset_id TEXT,                       -- null = one asset per distinct asset_id column value
  mapping_json TEXT NOT NULL,          -- { asset_id_col, ts_col, value_col, tag_key_col?, unit? }
  last_synced_at TEXT,
  last_synced_cursor TEXT,             -- max ts processed so far; sync is incremental
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_physiq_sense_bridges_project ON physiq_sense_bridges(project_id);
CREATE INDEX IF NOT EXISTS idx_physiq_sense_bridges_table ON physiq_sense_bridges(sense_table_id);
```

**API surface:**

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/v1/physiq/projects/:projectId/bridges` | Create a mapping (body: `{ sense_table_id, site_id, asset_id?, mapping }`) |
| `GET` | `/v1/physiq/projects/:projectId/bridges` | List bridges |
| `PATCH` | `/v1/physiq/bridges/:id` | Update mapping or pause/resume |
| `DELETE` | `/v1/physiq/bridges/:id` | Remove mapping (does not delete already-ingested readings) |
| `POST` | `/v1/physiq/bridges/:id/sync` | Trigger one-shot sync |

**Fix to existing endpoints:**

All `/v1/physiq/demo/seed-*` endpoints accept `{ project_id }` in the body and resolve that first; fall back to `ORDER BY created_at DESC LIMIT 1` only if not provided.

**Acceptance criteria:**
- E2E: upload a CSV to Sense (existing `POST /api/sense/projects/:id/connectors/:cid/csv-upload`), create a bridge pointing to that table with column mapping, run sync, verify `sense_asset_readings` contains the exact row count and values from the CSV.
- Unit: bridge sync is idempotent (re-running does not duplicate rows; uses `last_synced_cursor` for incremental pulls).
- Regression: demo seeder writes to the project passed in body, control tower row count reflects it immediately.

**Risks / mitigations:**
- *Risk:* Large Sense tables (100K+ rows) blow memory on initial sync. *Mitigation:* stream in chunks of 5K rows, commit between chunks.
- *Risk:* Time-zone mismatch on `ts` column. *Mitigation:* bridge mapping accepts `ts_format` (e.g., `'ISO'`, `'epoch_ms'`, `'epoch_s'`) and `ts_timezone` hints; normalise to UTC ISO on write.

**Effort:** Medium.

---

### Phase 2 — Project readiness & auto-detection

**Status:** ✅ **Implemented** (2026-04-13) — same design doc [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md).

**Goal:** When a user opens PhysIQ with a Sense project selected, the UI knows whether that project is ready, partially ready, or unusable — and *why*.

**Why it matters:** Users shouldn't be able to click demo buttons on a payroll project and see confusing results. Compatibility should be visible, not guessed.

**Scope — in:**
- New endpoint `GET /v1/physiq/projects/:projectId/readiness` returns a checklist.
- New service `physiq-readiness.ts` that inspects the project's Sense tables and scores each one for PhysIQ-compatibility.
- Auto-suggest column mapping for any candidate table.
- Auto-suggest industry based on column names, table names, connector source.

**Scope — out:**
- No **wizard** UI yet (Phase 3) — single **Setup** card is not a substitute for the 7-step flow in §5 Phase 3.
- No hard enforcement on bridge creation; readiness remains **advisory**.

**Readiness response shape:**

```json
{
  "project_id": "...",
  "ready": false,
  "industry_suggestion": { "pack_id": "healthcare", "confidence": 0.72, "reason": "columns matched: device_id, temperature, humidity" },
  "steps": [
    { "step": "sense_project_exists", "status": "done" },
    { "step": "has_tables_with_timeseries_shape", "status": "done", "detail": "2 of 5 tables have a timestamp + numeric column" },
    { "step": "industry_selected", "status": "pending" },
    { "step": "at_least_one_bridge_active", "status": "pending" },
    { "step": "first_sync_completed", "status": "pending" },
    { "step": "readings_threshold_met", "status": "pending", "detail": "need ≥20 readings per tag for feature-aggregate scoring" }
  ],
  "tables": [
    {
      "table_id": "...",
      "name": "lab_sensor_log",
      "score": 0.88,
      "candidate_mapping": { "asset_id_col": "device_id", "ts_col": "recorded_at", "value_col": "temperature_c", "unit": "°C" },
      "row_count": 14820
    }
  ]
}
```

**Detection heuristics (service-side):**

| Check | Rule |
|---|---|
| Timestamp column | Column with `data_type='datetime'` OR name matching `/ts|time|timestamp|recorded_at|created_at/i` AND sample values parseable as ISO or epoch |
| Numeric value column | `data_type='number'` AND column name matching `/temp|pressure|vibration|flow|power|voltage|current|rpm|humidity/i` |
| Asset id column | `is_foreign_key=true` OR name matching `/asset_id|device_id|machine_id|sensor_id|tag_id/i` AND `completeness_pct > 0.9` |
| Industry classifier | Token-match over column + table names against a bag per pack. Example: `{vibration, spindle, cnc, rpm, coolant}` → manufacturing; `{freezer, chiller, cold, ward, vaccine}` → healthcare; `{transformer, feeder, kv, voltage_kv}` → energy. Highest bag wins; below threshold → no suggestion. |

**Schema changes:** None. Readiness is computed on the fly from existing `sense_tables` + `sense_columns` rows.

**Acceptance criteria:**
- Given a Sense project with a CSV named `lab_sensors.csv` and columns `device_id, recorded_at, temperature_c`, the readiness endpoint suggests `healthcare` pack and correctly maps columns.
- Given an empty project, readiness returns `ready: false` with all prerequisite steps pending.
- Given a project with only payroll data, readiness returns `ready: false` and `tables: []` (no time-series candidates found).

**Risks / mitigations:**
- *Risk:* False positives on industry classification (a payroll column `employee_temperature` getting matched). *Mitigation:* require ≥3 signals above 0.6 confidence before surfacing a suggestion; show confidence, let user override.

**Effort:** Small-Medium.

---

### Phase 3 — Onboarding wizard

**Status:** ✅ **Implemented (2026-04-13)** — Wizard shell + derived steps + persistence (`manual_step`, `completed_at`), setup preview endpoint, `/physiq` header + empty-state CTAs, and UX document (`18-ONBOARDING-WIZARD-UX.md`). See UI test flow in `14-TESTING-SCENARIOS.md` **Scenario 32**.

**Goal:** A user with zero PhysIQ setup can go from "empty project" to "live dashboard" in under 5 minutes, with the UI guiding them through every step.

**Why it matters:** Today the product has no onboarding. Phase 1+2 give us the plumbing; Phase 3 makes it usable.

**Scope — in:**
- New web route `/physiq/setup/:projectId` — wizard shell.
- Steps (each persisted to `sense_projects.config.physiq_setup.step`):
  1. **Pick or confirm industry** — reads readiness suggestion, user accepts or overrides.
  2. **Pick source tables** — lists candidate tables with scores; user picks 1+.
  3. **Confirm column mapping per table** — pre-filled from readiness; user edits.
  4. **Preview** — ingests 100 rows to a scratch buffer, shows sample readings + chart.
  5. **Name your sites & assets** — user either accepts "one asset per distinct `asset_id_col` value" or renames manually.
  6. **Start sync** — creates bridges, triggers first sync, polls status.
  7. **Done** — links to control tower with live data.
- New `GET /v1/physiq/projects/:id/setup-state` returns `{ current_step, next_step, blocking_error? }`.
- Empty states on `/physiq` for projects not yet set up show a **Set up PhysIQ** CTA that deep-links into the wizard at the right step.

**Scope — out:**
- No 3D layout yet (Phases 4-5).
- No streaming (Phase 6).

**Config JSON additions:**

```json
{
  "physiq_setup": {
    "step": "mapping",
    "completed_at": null,
    "bridge_ids": ["..."],
    "last_error": null
  }
}
```

**Acceptance criteria:**
- A fresh user who has uploaded one CSV can complete the wizard end-to-end and see live readings in the control tower without reading any docs.
- Wizard survives a browser refresh — state is resumable from any step.
- If readiness degrades mid-wizard (user deletes the CSV), the wizard surfaces the blocker and offers to restart the relevant step.

**Risks / mitigations:**
- *Risk:* Wizard scope creeps as designers add steps. *Mitigation:* cap at 7 steps for v1; everything else is a "Advanced" link.

**Effort:** Medium-Large.

---

### Phase 4 — 3D layout (A): data-driven auto-generation

**Status:** ✅ **Grid + tree implemented (2026-04-15)** — `grid_v1` (default) and `tree_v1` ring layouts; same `POST …/autolayout` with optional JSON body `{ "mode": "tree_v1" }`. Remaining for very large sites: instancing/LOD in 3D viewers (see `19-3D-LAYOUT-AUTOGENERATION.md`).

**Goal:** Every asset has a deterministic `(x, y, z)` coordinate so the 3D Cosmos view stops being demo content and starts showing *your* plant.

**Why it matters:** The user wants to see their facility, not abstract planets. Even a crude auto-layout is valuable v1 — it lets us ship the streaming + animation work (Phase 6) without blocking on Vision extraction (Phase 5).

**Scope — in:**
- New column `sense_assets.position_json` (nullable TEXT, JSON: `{x, y, z, rotation?, scale?}`).
- Auto-layout service `physiq-autolayout.ts`:
  - Grid layout: sites on a world grid, lines within a site on an X axis, assets within a line spaced along Z.
  - Tree layout: site → line → asset as nested rings.
  - Force-directed: use relationships (same-line, same-asset-type, shared-tags) to cluster.
- Endpoint `POST /v1/physiq/sites/:siteId/autolayout` — (re)generates coordinates for all assets in the site.
- `/cosmos/sites/:siteId/layout` already exists — wire it to return the real `position_json` instead of the current `hashPosition3(id)` in `apps/api/src/services/physiq/cosmos-view.ts:27`.
- **MVP (2026-04-14):** mini R3F preview `PhysiqCosmosLayoutPreview.tsx` on `/cosmos?planet=physiq&site=` plus coordinate tables on the site page (same `GET …/layout` payload). Stretch: full-scene `PlantScene.tsx` replacing decorative planets with one continuous plant mesh.

**Scope — out:**
- No floor-plan image import (Phase 5).
- No manual drag-to-place editor (Phase 5 stretch).

**Schema changes:**

```sql
ALTER TABLE sense_assets ADD COLUMN position_json TEXT;
ALTER TABLE sense_lines  ADD COLUMN position_json TEXT;
```

(Wrapped in try/catch per the safe-migration rule.)

**Visual conventions:**
- Each asset rendered as a mesh whose **colour** = health bucket (green/yellow/orange/red) and **pulse frequency** = open anomaly severity.
- Each line rendered as a floor plane; each site as a bounded region.
- Camera defaults to an isometric top-down view; orbit controls for zoom/rotate.

**Acceptance criteria:**
- Running autolayout on `site-scenario1-factory` produces 5 asset meshes across 2 line floors, no overlaps, deterministic positions.
- Opening `/cosmos?planet=physiq&site=site-scenario1-factory` renders the 5 meshes.
- Hovering a mesh shows an asset tooltip; clicking deep-links to `/physiq/assets/:id`.

**Risks / mitigations:**
- *Risk:* Large sites (>500 assets) cause frame-rate drops. *Mitigation:* use instanced meshes (`<Instances>` from drei) and LOD — represent clusters as a single mesh when zoomed out.

**Effort:** Medium.

---

### Phase 5 — 3D layout (B): Vision-powered floor plan extraction

**Goal:** User uploads a PDF or image of their plant's floor plan; PhysIQ extracts asset positions and labels, then maps them onto the real `sense_assets` rows.

**Interim update (2026-04-14):** Before full Vision extraction, shipped a **Phase 5A viewer UX pass** on the site page:
- Full plant 3D diagram under `/physiq/sites/:siteId`
- Always-visible labels + details list
- Hover/click pin info card
- Critical asset red blink
- Viewer controls (isometric/top, labels on/off, blink on/off)

This de-risks operator usability while Phase 5 Vision extraction is built.

**Phase 5B foundation shipped (2026-04-14):**
- `POST /v1/physiq/sites/:siteId/layout/from-diagram` (diagram OCR text → heuristic asset mapping → optional apply)
- `GET /v1/physiq/layout/vision-diagrams` (picker source)
- `GET /v1/physiq/sites/:siteId/layout/extractions` (history/audit)
- New table `physiq_layout_extractions` for persisted extraction batches.

This provides an end-to-end UI loop while full bbox/geometry extraction lands.

**Why it matters:** Auto-layout (Phase 4) gives a *structural* view. A real floor plan gives a *spatial* view — operators immediately recognise their own facility. This is the "wow" moment.

**Scope — in:**
- Extend the existing Vision module (`apps/api/src/routes/vision.ts`) with a new diagram type: `floorplan_physiq`.
- New endpoint `POST /v1/physiq/sites/:siteId/layout/from-diagram` — body `{ diagram_id }`.
- AI service (Python, `apps/ai-service/`) gets a new pipeline:
  1. Rasterise PDF pages (via `pdf2image`).
  2. Send each page to a vision LLM (Claude 4 Opus with image input) with a prompt: *"Find every labeled rectangle or icon that represents a machine, tank, or asset. Return JSON: `[{label, bbox:[x,y,w,h], confidence}]`."*
  3. Run OCR on each bbox to confirm labels.
  4. Normalise bboxes to floor-plan coordinates (flat XZ plane with configurable Y).
- Persist extractions in `physiq_layout_extractions` (pending user review).
- User-facing review screen: side-by-side of the diagram with extracted boxes; user confirms "bbox → asset name", accepts/rejects each match.
- Confirmed matches write `position_json` to the matching `sense_assets` row (matched by fuzzy name; manual picker if ambiguous).

**Scope — out:**
- No multi-floor support in v1 (treat each page as one floor, concat via `y` offset).
- No auto-routing of pipes/conveyors between assets.

**Schema changes:**

```sql
CREATE TABLE IF NOT EXISTS physiq_layout_extractions (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  diagram_id TEXT NOT NULL,         -- FK to vision_diagrams.id
  page_number INTEGER DEFAULT 1,
  extractions_json TEXT NOT NULL,   -- array of {label, bbox, confidence, matched_asset_id?}
  status TEXT DEFAULT 'pending',    -- pending | reviewed | applied
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
```

**Acceptance criteria:**
- Upload a sample warehouse floor plan (PDF), system extracts ≥80% of labeled assets with confidence >0.7.
- User reviews and applies extractions; `sense_assets.position_json` is populated for each matched asset.
- 3D scene now renders the real floor plan as a texture on the ground plane, with asset meshes placed at extracted coordinates.

**Risks / mitigations:**
- *Risk:* Vision LLM hallucinates asset labels. *Mitigation:* cross-check OCR text against bbox — if the OCR'd text is not in the confirmed asset list, mark low confidence and surface in review.
- *Risk:* Cost per extraction (Claude vision calls aren't cheap). *Mitigation:* cache extractions per diagram hash; re-run only on explicit user request.
- *Risk:* Non-English floor plans. *Mitigation:* v1 supports English only; log and skip non-matches, user can manually place them via drag-and-drop (stretch: Phase 5.5).

**Effort:** Large.

---

### Phase 6 — Real-time streaming + animated 3D

**Status:** ✅ **SSE MVP (2026-04-15)** — `GET /v1/physiq/sites/:siteId/stream` with server-side fan-out on ingest / anomaly / health / state transitions. **Animated 3D** mesh tweens remain a follow-up (Cosmos/site viewers still primarily REST).

**Goal:** Readings flow into the UI live (sub-second to few-seconds latency). Assets in the 3D view pulse, change colour, and animate when anomalies happen — all without page refresh.

**Why it matters:** This is the feature that turns PhysIQ from a reporting tool into an operations room.

**Scope — in:**
- New SSE endpoint `GET /v1/physiq/sites/:siteId/stream` — emits `reading`, `anomaly`, `health_changed`, `state_changed` events.
- Reuse existing SSE pattern from `apps/api/src/routes/chat.ts`.
- Server-side event fan-out: when `applyPhysiqReadingsBatch()` or `detectAssetAnomalies()` writes to the DB, it publishes to an in-process `EventEmitter` (or Redis pub/sub if clustered); the SSE endpoint subscribes.
- Client hook `usePhysiqStream(siteId)` — wraps `EventSource`, buffers events, emits state updates via React Query cache invalidation.
- Animation layer:
  - Asset meshes tween colour on health change (200ms).
  - On anomaly event: sphere pulses outward for 1.5s, severity-coded colour.
  - On state change (running → fault): mesh rotates/shakes briefly.
- Control tower auto-updates: no more manual refresh. Each row subscribes to a per-site aggregate stream.

**Scope — out:**
- No bidirectional control (user cannot send commands *to* assets from the 3D view; read-only observation).
- No multi-cursor / shared cursor.

**Schema changes:** None. Streaming is purely a read concern over existing tables.

**Acceptance criteria:**
- With the MQTT simulator (`mqtt-sim.ts` from doc 15) running, open the site's 3D view in a browser — the target asset's mesh visibly pulses within 2 seconds of the spike reading being ingested.
- Close the browser tab → SSE connection releases; server-side subscriber count drops to 0 within 5 seconds.
- Reconnect (browser back) → stream resumes from current state (no replay needed; UI fetches a snapshot on mount and then deltas from the stream).

**Risks / mitigations:**
- *Risk:* Fan-out storm on a site with 1000+ viewers. *Mitigation:* throttle per-viewer to max 10 events/sec via server-side debouncing; coalesce rapid health changes.
- *Risk:* Load balancer buffers SSE. *Mitigation:* document required deployment config (`X-Accel-Buffering: no`, disable compression for `text/event-stream`).

**Effort:** Medium-Large.

---

### Phase 7 — Industry-agnostic extensibility

**Status:** ✅ **MVP (2026-04-15)** — `physiq_industry_packs` table (seeded built-ins), `POST /v1/physiq/industry-packs`, merged `GET …/industry-packs`, `sense_asset_tags.detection_rules_json` with `threshold_breach`, `no_data`, `rate_of_change` evaluated beside z-score. **Out of original spec:** visual rule builder UI (still API/JSON).

**Goal:** A company in an industry we don't ship a pack for (e.g., semiconductor fab, wastewater treatment, data centre) can add their own pack — custom terminology, custom detection rules, custom KPI labels — without code changes.

**Why it matters:** Hardcoded packs are a ceiling on TAM. Every unsupported industry is a lost customer.

**Scope — in:**
- Lift `INDUSTRY_PACK_PRESETS` out of code (`apps/api/src/services/physiq/industry-packs.ts`) and into a DB table `physiq_industry_packs`.
- Seed existing 5 presets on first run; preserve behaviour.
- New endpoint `POST /v1/physiq/industry-packs` — user creates a custom pack with `{pack_id, label, terminology, kpi_labels, detection_rules}`.
- Per-pack detection rules (new — not just z-score):
  - `threshold_breach` — value crosses a hard min/max (cold chain: temperature > -15°C).
  - `rate_of_change` — value changes faster than X per minute.
  - `no_data` — no readings received in N minutes (silent sensor).
  - `z_score` — existing statistical outlier.
- Rules composed per-tag via `sense_asset_tags.detection_rules_json`.

**Scope — out:**
- No visual rule builder in v1; rules come in via API/JSON. UI builder is a follow-up.

**Schema changes:**

```sql
CREATE TABLE IF NOT EXISTS physiq_industry_packs (
  pack_id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  terminology_json TEXT NOT NULL,
  kpi_labels_json TEXT NOT NULL,
  a_model_stages_json TEXT,
  detection_rules_json TEXT,       -- default rules applied to all tags in this pack
  is_builtin INTEGER DEFAULT 0,
  created_by TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
ALTER TABLE sense_asset_tags ADD COLUMN detection_rules_json TEXT;
```

**Acceptance criteria:**
- User POSTs a custom pack `{pack_id: "semiconductor_fab", label: "Semi Fab", ...}`. Pack appears in the UI dropdown.
- A tag configured with `{type: "threshold_breach", max: 85}` triggers an anomaly the instant a reading exceeds 85, not waiting for statistical baseline.
- Existing 5 presets behave identically after migration.

**Risks / mitigations:**
- *Risk:* Malformed detection rule JSON crashes workers. *Mitigation:* validate on write with a JSON schema; runtime guards + skip-on-error.

**Effort:** Medium.

---

### Phase 8 — Utilisation, OEE, capacity analytics

**Status:** ✅ **MVP (2026-04-15)** — `sense_asset_states` + `sense_asset_utilization`, `GET /v1/physiq/assets/:id/utilization`, `GET /v1/physiq/assets/:id/oee`, `design_throughput` columns, asset-page summary. Buckets are hourly approximations; OEE **quality** awaits a mapped signal.

**Goal:** Beyond "is it broken?" — answer "how busy is it, how efficient, how close to capacity?"

**Why it matters:** Anomaly + health tells you about failures. Utilisation tells you about throughput, idle time, bottlenecks — the operational metrics that justify the platform to a plant manager.

**Scope — in:**
- New table `sense_asset_states` — every state transition stored (running / idle / fault / maintenance / offline).
- Derivation rules per asset (default + per-pack override):
  - `running` → at least one tag reading in the last N minutes AND value within normal range.
  - `fault` → open anomaly of severity ≥ high.
  - `idle` → readings present but value below activity threshold.
  - `offline` → no readings for > X minutes.
- Aggregation worker `physiq-utilization-worker.ts` — rolls up 5-minute, 1-hour, 1-day utilisation buckets.
- New table `sense_asset_utilization` — precomputed buckets for dashboard speed.
- OEE calculation (manufacturing pack only, v1):
  - **Availability** = running_time / scheduled_time
  - **Performance** = actual_throughput / design_throughput (needs `sense_assets.design_throughput` field)
  - **Quality** = good_units / total_units (needs quality signal or tag mapping)
  - OEE = A × P × Q
- New endpoints `GET /v1/physiq/assets/:id/utilization?range=24h` and `…/oee?range=7d`.
- New dashboard widgets on the asset detail page: utilisation sparkline, state-timeline (Gantt-like), OEE gauge.

**Scope — out:**
- No predictive maintenance schedule (further phase).
- No multi-asset capacity optimisation solver (specialist work).

**Schema changes:**

```sql
CREATE TABLE IF NOT EXISTS sense_asset_states (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  state TEXT NOT NULL,              -- running | idle | fault | maintenance | offline
  ts_start TEXT NOT NULL,
  ts_end TEXT,                       -- null = current state
  source TEXT NOT NULL,              -- derivation_rule | manual | api
  details_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_sense_asset_states_asset_start ON sense_asset_states(asset_id, ts_start DESC);

CREATE TABLE IF NOT EXISTS sense_asset_utilization (
  asset_id TEXT NOT NULL,
  bucket_start TEXT NOT NULL,
  bucket_size TEXT NOT NULL,         -- '5m' | '1h' | '1d'
  running_sec INTEGER DEFAULT 0,
  idle_sec INTEGER DEFAULT 0,
  fault_sec INTEGER DEFAULT 0,
  maintenance_sec INTEGER DEFAULT 0,
  offline_sec INTEGER DEFAULT 0,
  PRIMARY KEY (asset_id, bucket_size, bucket_start)
);

ALTER TABLE sense_assets ADD COLUMN design_throughput REAL;
ALTER TABLE sense_assets ADD COLUMN design_throughput_unit TEXT;
```

**Acceptance criteria:**
- After 24 hours of the cold-chain simulator running (doc 15, Example 2), the utilisation endpoint reports coherent percentages (≥95% running for the 3 stable units, some `fault` time for the drifting freezer).
- Manufacturing asset with filled `design_throughput` and quality tag returns a plausible OEE number (0-100%).

**Risks / mitigations:**
- *Risk:* State transitions are noisy (flapping between running/idle every few seconds). *Mitigation:* apply a 30-second debounce before emitting a transition.

**Effort:** Medium-Large.

---

## 6. Data model — final shape after all phases

New tables introduced by the roadmap (all `CREATE TABLE IF NOT EXISTS`):

| Table | Introduced in | Purpose |
|---|---|---|
| `physiq_sense_bridges` | Phase 1 | Column mapping from Sense tables to PhysIQ readings |
| `physiq_layout_extractions` | Phase 5 | Vision-extracted asset bboxes pending user review |
| `physiq_industry_packs` | Phase 7 | Pluggable industry presets + detection rules |
| `sense_asset_states` | Phase 8 | State transition history per asset |
| `sense_asset_utilization` | Phase 8 | Pre-aggregated utilisation buckets |

New columns on existing tables (all wrapped in try/catch):

| Table | Column | Introduced in |
|---|---|---|
| `sense_assets` | `position_json` | Phase 4 |
| `sense_assets` | `design_throughput`, `design_throughput_unit` | Phase 8 |
| `sense_lines` | `position_json` | Phase 4 |
| `sense_asset_tags` | `detection_rules_json` | Phase 7 |

New keys in `sense_projects.config` (append-only):

| Key | Introduced in |
|---|---|
| `physiq_setup` | Phase 3 |
| `physiq_layout_mode` | Phase 4 (`'auto'` / `'diagram'` / `'manual'`) |

---

## 7. Security & multi-tenancy checkpoints per phase

| Phase | New surface | Tenant isolation check |
|---|---|---|
| 1 | Bridges, sync worker | Bridge row must have `project_id`; every sync query joins `JOIN sense_projects sp ON sp.id = b.project_id WHERE sp.user_id = ?` |
| 2 | Readiness | Endpoint gated by `project.user_id = current_user` |
| 3 | Wizard | No new tenant boundaries; relies on Phase 1+2 gates |
| 4 | Autolayout | Endpoint gated by site → project → user ownership |
| 5 | Vision extraction | Diagram ownership already enforced by Vision module; layout extraction inherits |
| 6 | SSE stream | Endpoint resolves site → project → user on connect; disconnects immediately if ownership changes (e.g., user demoted) |
| 7 | Custom packs | Pack visibility: `is_builtin=1` visible to all; custom packs visible only to creating user's tenant (add `org_id` when multi-tenant org is in scope) |
| 8 | Utilisation | Aggregation worker writes per-asset rows; reads gated like all other PhysIQ endpoints |

---

## 8. Open questions — decisions needed before kickoff

1. **Sequencing — Phase 4 before or after Phase 6?** If we ship Phase 6 (streaming) on auto-layout (Phase 4) first, users see motion but generic geometry. If we block on Phase 5 (Vision floor plans), streaming work waits. Recommend 1→2→3→4→6→5→7→8.

2. **Vision extraction cost** — Phase 5's LLM calls are expensive. Do we bill per-extraction to customers, cap it, or absorb cost? Needs product input.

3. **OEE requires quality signal** — some industries don't have per-unit quality data. Should OEE degrade gracefully (show A×P only) or require quality tag mapping as a prerequisite?

4. **Multi-floor sites** — Phase 5 treats each PDF page as a floor. Do we model this as multiple `sense_lines` per site (line-per-floor), or add a dedicated `floor` concept? Recommendation: reuse `sense_lines.type='floor'` to avoid schema expansion.

5. **Custom pack sharing** — Phase 7 is tenant-scoped. Do we eventually want a marketplace / public pack catalogue? Out of scope for v1 but worth not closing the door.

6. **Sense table types that are not time-series** — what do we do with master-data tables (e.g., asset registry, parts catalogue)? Recommendation: Phase 1 bridges are time-series only; a future phase can add "master-data bridges" that populate `sense_assets` from a catalogue table.

7. **Historical backfill** — when a bridge is created, do we ingest the entire history of the source table, or only new rows from the creation time forward? Recommendation: user-chosen via `initial_backfill_from` timestamp on bridge creation.

---

## 9. Success metrics

Per-phase success is measured against these product KPIs:

| KPI | Baseline (today) | Target after Phase 8 |
|---|---|---|
| Time for a new user to see live data from their own source | ∞ (no path exists) | < 15 minutes including upload |
| % of Sense projects that end up PhysIQ-active | ~0% | > 40% |
| Mean time to detect a real anomaly from user data | N/A | < 30 seconds from ingest |
| 3D view frame rate on a 200-asset site | N/A | ≥ 50 fps on mid-tier laptop |
| OEE accuracy vs customer's existing MES (when comparable) | N/A | ± 3 percentage points |

---

## 10. Document index

| Phase | Deliverable docs to create |
|---|---|
| 1 | `17-SENSE-PHYSIQ-BRIDGE-DESIGN.md` ✅ |
| 2 | Updates to `14-TESTING-SCENARIOS.md` — **Scenario 31** (Sense bridge + readiness E2E) ✅ |
| 3 | `18-ONBOARDING-WIZARD-UX.md` (UX + copy) ✅ · Test flow in `14` Scenario 32 |
| 4 | `19-3D-LAYOUT-AUTOGENERATION.md` ✅ |
| 5 | `20-VISION-FLOORPLAN-EXTRACTION.md` (optional deep-dive) |
| 6 | **Scenario 34** in `14-TESTING-SCENARIOS.md` + inline SSE payloads in `site-stream-bus.ts` |
| 7 | **Scenario 34** + `industry-packs.ts` / `rule-detectors.ts` |
| 8 | **Scenario 34** + `utilization.ts` |

Each deliverable doc should include: API contracts, DB schema delta, UI mockups, acceptance tests, rollback plan.

---

## 11. What this roadmap deliberately does not cover

- **Predictive maintenance / RUL (remaining useful life)** — requires labelled failure data; treat as a follow-on phase after Phase 8 once we have enough operational history.
- **Digital twin simulation** — running what-if scenarios on the 3D model. Post-Phase 8.
- **AR/VR interfaces** — field technicians with headsets. Out of scope.
- **Edge compute deployment** — PhysIQ engine running on-prem at the plant. The current `/bridge/*` endpoints assume the edge gateway is upstream; making PhysIQ *itself* run at the edge is a separate product line.
- **Regulatory compliance packs (GxP, NERC CIP)** — audit trail, validation reports. Post-v1.

---

*End of roadmap. Comments, objections, and phase re-ordering proposals welcome before kickoff.*
