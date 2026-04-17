# Gruveon PhysIQ — Complete Testing & Demo Scenarios

> **Last Updated:** 2026-04-15 (35 scenarios; **Scenario 35** — Vision floor plan → validate vs system → gated 3D + interactive bbox overlay; **Scenario 34** — Phases 4–8 completion: tree autolayout, SSE stream, tag rules, utilisation/OEE UI)
> **Purpose:** Step-by-step instructions to test every PhysIQ feature end-to-end, covering happy paths, edge cases, error handling, and security.
> **Audience:** Anyone who can access the Gruveon UI and run curl commands.
> **Status Key:** ⏳ Not Run | ✅ Passed | ❌ Failed | ⚠️ Partial

---

## What is PhysIQ?

**PhysIQ** is Gruveon's **Physical & Predictive AI** module. It brings real-time intelligence to physical assets — factory machines, warehouse conveyors, building HVAC systems, hospital lab equipment, and energy infrastructure.

### How It Works

```
Physical World (factories, warehouses, hospitals, buildings)
      |
      v
Data Ingestion (Sense CSV → **bridge sync**, sensors, MQTT, OPC-UA, batch APIs)
      |
      v
PhysIQ Schema: Sites → Lines → Assets → Tags → Readings
      |
      v
Anomaly Detection (z-score statistical outlier detection)
      |
      v
Health Scoring (dual models: heuristic_v1 + feature_aggregate_v1)
      |
      v
PhysIQ Agent (deterministic Q&A: site counts, anomalies, health, risk)
      |
      v
Actions: Orbit Workflows → Timeline Events → Cosmos 3D Visualization
```

### Real-World Value

| Industry | What PhysIQ Does | Business Impact |
|----------|-----------------|-----------------|
| **Manufacturing** | Monitors machine temperature, vibration, pressure in real-time. Detects anomalies before equipment fails. | Reduce unplanned downtime by 30-50%. A single hour of downtime in automotive can cost $50K+. |
| **Logistics** | Tracks conveyor health, sorter performance, cold-chain temperatures across warehouses. | Prevent package delays. A conveyor failure in peak season = 10,000+ delayed parcels. |
| **Smart Buildings** | Monitors HVAC energy consumption, occupancy comfort, elevator health. | Cut energy costs 15-25%. HVAC is 40% of commercial building energy spend. |
| **Healthcare** | Watches lab freezer temperatures, sterilizer cycles, MRI uptime. | Protect $500K+ of biological samples from a single freezer failure. |
| **Energy** | Tracks transformer health, pump vibration, solar panel degradation. | Prevent cascading grid failures. One transformer failure = 50,000 homes without power. |

### Key Concepts

| Concept | What It Means | Example |
|---------|--------------|---------|
| **Site** | A physical location — a plant, warehouse, hospital, or building | "Gruve Keka Plant" in Pune, India |
| **Line** | A production line, zone, or floor within a site | "Line 1 — Packaging" with 3 machines |
| **Asset** | A physical machine, system, or device being monitored | "Filler-01" — a liquid filling machine |
| **Tag** | A sensor signal or measurement point on an asset | "temperature" reading in °C every minute |
| **Reading** | A single timestamped sensor value | `{ ts: "2026-04-07T10:00:00Z", value: 42.5 }` |
| **Anomaly** | A statistically unusual reading (z-score > 2 std deviations from mean) | Temperature spike from 40°C to 55°C |
| **Health Score** | 0-100 score indicating asset condition (100 = perfect) | Score of 45 = "high risk" — needs attention |
| **Risk Bucket** | Human-readable risk level derived from health score | `low` (≥80), `medium` (60-79), `high` (40-59), `critical` (<40) |
| **Industry Pack** | Terminology preset for an industry (changes labels, not data) | Manufacturing: "Plant/Machine/Line" vs Logistics: "Warehouse/System/Zone" |

### Dual Health Scoring — Why Two Models?

PhysIQ runs **two** health scoring models on every asset:

| Model | Name | How It Works | When It's Best |
|-------|------|-------------|----------------|
| **Heuristic v1** | `heuristic_v1` | Penalty-based: starts at 100, deducts for open anomalies (critical=-25, high=-15, medium=-8, low=-4) and signal variability | Works immediately, even with few readings. Good baseline. |
| **Feature Aggregate v1** | `feature_aggregate_v1` | Statistical features: max z-score across all tags (7x weight) + mean coefficient of variation (22x weight). Needs ≥20 readings per tag. | More accurate with sufficient data. Captures subtle degradation patterns. |

Both scores are stored and displayed side-by-side. The feature aggregate model returns `null` if there aren't enough readings yet — it gracefully falls back to heuristic only.

---

## Environment

| Service | URL | Required? |
|---------|-----|-----------|
| Web UI | http://localhost:3001 | Yes |
| API Gateway | http://localhost:4001 | Yes |
| AI Service | http://localhost:8001 | Optional (only for Orbit LLM agents) |
| Qdrant | http://localhost:6333 | No (PhysIQ does not use vector search) |

> **Note:** PhysIQ is simpler to run than Sense — it does **not** require Qdrant or the AI service for core flows. Only 2 terminals needed.

---

## Starting the Services

Open **2 terminals** and run one command per terminal:

### Terminal 1 — API Gateway (Node.js, port 4001)

```bash
cd apps/api
pnpm dev
```

### Terminal 2 — Web App (Next.js, port 3001)

```bash
cd apps/web
pnpm dev
```

### Verify all services are running

```bash
curl -s http://localhost:4001/health && echo " <- API OK"
# Then open http://localhost:3001 in a browser
```

---

### Get Auth Token

```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo $TOKEN
```

### Automated Regression Tests (from repo root)

```bash
pnpm physiq:accuracy      # Deterministic agent answer tests
pnpm physiq:edge-smoke     # Edge/MQTT gateway smoke tests
```

---

## Progress Tracker

| # | Title | Phase | Status |
|---|-------|-------|--------|
| 1 | API Health & Framework Readiness | Foundation | ✅ |
| 2 | Sense Project Prerequisite | Foundation | ✅ |
| 3 | PhysIQ Home — Control Tower | Control Tower | ✅ |
| 4 | Manufacturing Demo Seed | Demo | ✅ |
| 5 | Scenario 1 — Factory AI Co-Pilot (2 Lines, 5 Assets) | Demo | ✅ |
| 6 | Logistics Demo Seed | Demo | ✅ |
| 7 | Buildings Demo Seed | Demo | ✅ |
| 8 | Industry Pack Selection & Terminology | Configuration | ✅ |
| 9 | Site Detail — Assets, Stats, Metadata | Drill-Down | ✅ |
| 10 | Asset Detail — Tags, Sparklines, Health, Anomalies | Asset Intelligence | ✅ |
| 11 | Run Anomaly Detection (z-score) | Predictive AI | ✅ |
| 12 | Score Health (Dual Models) | Predictive AI | ✅ |
| 13 | PhysIQ Agent — Deterministic Q&A | Agent | ✅ |
| 14 | PhysIQ Agent — Site-Scoped Questions | Agent | ✅ |
| 15 | Orbit Agent / Embed Setup | Agent | ⚠️ |
| 16 | Workflow Templates — List & Install | Actions | ✅ |
| 17 | Asset Timeline — Event Tracking | Actions | ✅ |
| 18 | Batch Ingestion — Sites | Data Ingestion | ✅ |
| 19 | Batch Ingestion — Assets | Data Ingestion | ✅ |
| 20 | Batch Ingestion — Readings | Data Ingestion | ✅ |
| 21 | MQTT Bridge Ingest | Physical AI | ✅ |
| 22 | OPC-UA Bridge Ingest | Physical AI | ✅ |
| 23 | Cosmos — Industries & Planets | 3D Visualization | ✅ |
| 24 | Cosmos — Site Layout & Live State | 3D Visualization | ✅ |
| 25 | Site Compare / Multi-Select | Control Tower | ✅ |
| 26 | Tag Metadata — PATCH & PhysIQ Facets | Connector Metadata | ✅ |
| 27 | CI — Accuracy & Edge Smoke Tests | Quality | ✅ |
| 28 | Edge Origin + Cloud Rescore | Edge AI | ⚠️ |
| 29 | Cross-Industry Pack Switching | Enterprise | ⚠️ |
| 30 | Full E2E Demo — Seed to Agent to Workflow | E2E Demo | ✅ |
| 31 | Sense → PhysIQ — Readiness, Bridge, Sync (real CSV) | Data bridge | ✅ |
| 32 | Phase 3 — Setup wizard (`/physiq/setup/:projectId`) | Onboarding | ✅ |
| 33 | Phase 4 — Site auto-layout + Cosmos persisted positions | 3D layout | ✅ |
| 34 | Phases 4–8 — Tree layout, SSE, rules, utilisation/OEE (UI) | Physical AI | ✅ |

---

## Quick UI Path Reference

| # | Scenario | Browser Path | Key UI Action |
|---|----------|-------------|---------------|
| 1 | Framework check | — | `curl /v1/physiq/framework` |
| 2 | Sense project | `/sense` | Create a project (prerequisite) |
| 3 | Control tower | `/physiq` | View sites table, filters, sorting |
| 4 | Manufacturing demo | `/physiq` | Click **Manufacturing demo** button |
| 5 | Factory co-pilot | `/physiq` | Click **Scenario 1: Factory co-pilot** button |
| 6 | Logistics demo | `/physiq` | Click **Logistics demo** button |
| 7 | Buildings demo | `/physiq` | Click **Buildings demo** button |
| 8 | Industry pack | `/physiq` | Change **Industry pack** dropdown |
| 9 | Site drill-down | `/physiq/sites/[siteId]` | Click site name from control tower |
| 10 | Asset detail | `/physiq/assets/[assetId]` | Click asset name from site page |
| 11 | Anomaly detection | `/physiq/assets/[assetId]` | Click **Run anomaly detection** |
| 12 | Health scoring | `/physiq/assets/[assetId]` | Automatic after anomaly detection |
| 13 | Agent chat | `/physiq` | Type question in agent panel → **Ask** |
| 14 | Agent site-scoped | `/physiq` | Select site in **Scope** dropdown → ask |
| 15 | Orbit agent | `/physiq/sites/[siteId]` | Agent settings section |
| 16 | Workflow templates | `/physiq` | **Install** on template cards |
| 17 | Asset timeline | `/physiq/assets/[assetId]` | Scroll to "Activity and automations" |
| 18-20 | Batch ingestion | — | API-only: `POST /v1/physiq/sites|assets|readings/batch` |
| 21-22 | Bridge ingest | — | API-only: `POST /v1/physiq/bridge/mqtt|opcua` |
| 23-24 | Cosmos | `/cosmos` | PhysIQ planets and site views |
| 25 | Site compare | `/physiq` | Check **Compare** boxes on 2-4 sites |
| 31 | Sense → PhysIQ bridge | `/physiq` (project selected) | **Sense → PhysIQ Setup** card: readiness → **+ New bridge** → **Sync now** |
| 32 | Setup wizard | `/physiq/setup/[projectId]` | **Setup wizard** next to Sense project dropdown, or open URL directly |
| 33 | Auto-layout | `/physiq/sites/[siteId]` | Click **Run auto-layout**, then **Open in Cosmos** |
| 34 | Live stream + util/OEE | `/physiq/assets/[assetId]` | Open asset → see **Utilisation & OEE** + **Site stream** line; trigger readings or **Run anomaly detection** and watch live hint update |
| 34 | Tree autolayout | API or site tooling | `POST /v1/physiq/sites/:siteId/autolayout` with body `{"mode":"tree_v1"}` |
| 34 | Custom industry pack | API | `POST /v1/physiq/industry-packs` with JSON body (then pick pack in project config if wired) |
| 34 | Tag detection rules | API | `PATCH .../tags/:tagId` with `detection_rules_json` (e.g. threshold / no_data) |

---

### 5-Minute Smoke Test (Happy Path Only)

Run these steps in order to verify the core pipeline:

```
1.  curl http://localhost:4001/v1/physiq/framework → schema.ready: true
2.  Open /physiq → click "Scenario 1: Factory co-pilot"
3.  Verify "Gruve Keka Plant" appears in control tower table
4.  Click "Gruve Keka Plant" → site detail shows 5 assets across 2 lines
5.  Click "Filler-01" asset → tags, sparklines, anomalies, health visible
6.  In agent panel (back on /physiq): ask "How many open anomalies?"
7.  Click "Logistics demo" → "Regional DC — West" appears
8.  Click "Buildings demo" → "HQ Tower A" appears
9.  Run: pnpm physiq:accuracy && pnpm physiq:edge-smoke
10. (Optional) **Scenario 31** — Sense CSV → bridge → sync
11. (Optional) **Scenario 32** — open **Setup wizard** and walk all seven steps
```

---

## Prerequisites

Before starting any scenario:

1. **API + Web running** (see "Starting the Services" above)
2. **A Sense project exists** — PhysIQ sites belong to Sense projects. Navigate to `/sense` and create one if none exist.
3. **Auth token obtained** (see "Get Auth Token" above)

---

## Scenario 1: API Health & Framework Readiness

**Phase:** Foundation
**Status:** ✅ Implemented
**Features:** Schema validation, model version reporting, capability flags
**Time:** ~2 min
**Real-World Context:** Before deploying PhysIQ to a factory floor, the operations team checks that all database tables exist and all AI models are registered. This is the "pre-flight check" equivalent.

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Health endpoint | `GET /v1/physiq/health` | Quick check: site count + schema readiness |
| Framework endpoint | `GET /v1/physiq/framework` | Detailed: 8 tables checked, 2 model IDs, 7 capability flags |
| Schema init | `initPhysiqSchema()` in `physiq.ts` | Creates 8 tables with `CREATE TABLE IF NOT EXISTS` on startup |
| Service | `apps/api/src/services/physiq/framework.ts` | `getPhysiqFrameworkStatus()` queries `sqlite_master` |

### Step 1 — Health check

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/health" | jq .
```

**Expected response:**
```json
{
  "ok": true,
  "sites": 0,
  "framework_version": "1.0.0",
  "schema_ready": true
}
```

> `sites: 0` is normal before seeding any demo data. After seeding, this number increases.

### Step 2 — Full framework status

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/framework" | jq .
```

**Expected response:**
```json
{
  "ok": true,
  "framework_version": "1.0.0",
  "schema": {
    "expected_tables": ["sense_sites","sense_lines","sense_assets","sense_asset_tags","sense_asset_readings","sense_asset_predictions","sense_asset_anomalies","physiq_timeline_entries"],
    "present": ["sense_sites","sense_lines","sense_assets","sense_asset_tags","sense_asset_readings","sense_asset_predictions","sense_asset_anomalies","physiq_timeline_entries"],
    "ready": true
  },
  "models": {
    "heuristic": "heuristic_v1",
    "feature_aggregate": "feature_aggregate_v1"
  },
  "capabilities": {
    "deterministic_agent": true,
    "cosmos_apis": true,
    "mqtt_opcua_bridges": true,
    "workflow_templates": true,
    "dual_health_scoring": true,
    "edge_origin_anomalies": true,
    "industry_packs": true
  }
}
```

### What each capability means

| Capability | What it enables |
|------------|----------------|
| `deterministic_agent` | PhysIQ agent answers questions using pure SQL — no hallucinations |
| `cosmos_apis` | 3D visualization endpoints for industry planets, site layouts, live state |
| `mqtt_opcua_bridges` | Edge gateway ingestion from MQTT brokers and OPC-UA servers |
| `workflow_templates` | Pre-built Orbit workflows triggered by anomalies and health changes |
| `dual_health_scoring` | Two independent health models run side-by-side on every asset |
| `edge_origin_anomalies` | Anomalies track whether they originated from edge or cloud |
| `industry_packs` | Terminology presets for manufacturing, logistics, buildings, healthcare, energy |

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `schema_ready: false` | Tables not created | Restart the API server — `initPhysiqSchema()` runs on startup |
| `401 Unauthorized` | Missing or expired token | Re-run the "Get Auth Token" step |
| Connection refused | API not running | Start Terminal 1: `cd apps/api && pnpm dev` |

---

## Scenario 2: Sense Project Prerequisite

**Phase:** Foundation
**Status:** ✅ Implemented
**Features:** PhysIQ sites are children of Sense projects
**Time:** ~2 min
**Real-World Context:** In an enterprise deployment, each business unit or facility group has its own Sense project. PhysIQ sites (plants, warehouses) are organized under these projects for access control and data isolation.

### Why this matters

Every PhysIQ site belongs to a Sense project via `sense_sites.project_id`. Without a project, you cannot create sites. The demo seed buttons automatically find or use an existing project.

### Step 1 — Check if a project exists

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects" | jq '.projects[0] | {id, name}'
```

> If this returns data, you're ready. If `projects` is empty, create one:

### Step 2 — Create a Sense project (if needed)

> 🖥️ **On Screen:** Navigate to `http://localhost:3001/sense`
> 🖱️ **Action:** Click **New Project** → Name = `PhysIQ Demo` → Create
> ✅ **Expected:** Project card appears in the grid

```bash
# Or via API:
curl -s -X POST "http://localhost:4001/v1/sense/projects" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"PhysIQ Demo","icon":"🏭"}' | jq '.project.id'
```

### Step 3 — Verify on PhysIQ page

> 🖥️ **Navigate to:** `http://localhost:3001/physiq`
> ✅ **Expected:** The **Sense project** dropdown shows your project name
> ✅ **Expected:** If no sites exist yet, an empty state shows: "No sites found. Seed a demo or create sites via the API."

---

## Scenario 3: PhysIQ Home — Control Tower

**Phase:** Control Tower
**Status:** ✅ Implemented
**Features:** Sites table with filtering, sorting, comparison, industry filter, project filter, agent panel
**Time:** ~5 min
**Real-World Context:** A VP of Operations opens the control tower at 8 AM to see all 12 factories across 3 countries. They sort by health score to find the worst-performing plant, filter by "manufacturing" to exclude warehouses, and compare 3 plants side-by-side.

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| API | `GET /v1/physiq/sites` | Returns all sites with health_score, open_anomalies, critical_assets |
| Frontend | `apps/web/src/app/(app)/physiq/page.tsx` | Control tower table with sort, filter, compare |
| Industry filter | `?industry=manufacturing` query param | Server-side filter |
| Project filter | Client-side dropdown | Filters sites by project_id |

### Step 1 — Navigate to PhysIQ home

> 🖥️ **Navigate to:** `http://localhost:3001/physiq`
> ✅ **Expected:** Page header shows "PhysIQ" with description "Physical & predictive AI for your plants, warehouses, buildings, and assets."

### Step 2 — Understand the layout

The `/physiq` page has these sections from top to bottom:

| Section | What it shows |
|---------|--------------|
| **Header** | Title + demo seed buttons (Manufacturing, Scenario 1, Logistics, Buildings) + Refresh + Open Sense Data |
| **Project & Pack** | Sense project dropdown + Industry pack dropdown (terminology) |
| **Workflow Templates** | 3 cards for installable Orbit workflows |
| **Agent Panel** | Question input + quick-question buttons + site scope selector |
| **Control Tower** | Sites table with Compare checkboxes, sortable columns, actions |

### Step 3 — Demo seed buttons explained

| Button | What it seeds | Sites created | Assets | Readings |
|--------|--------------|---------------|--------|----------|
| **Manufacturing demo** | Simple single-plant demo with temperature anomaly | 1 ("Demo Plant") | 1 conveyor | 60 readings + 1 spike |
| **Scenario 1: Factory co-pilot** | Full factory with 2 production lines | 1 ("Gruve Keka Plant") | 5 machines | 300+ readings, anomalies, health scores |
| **Logistics demo** | Warehouse with logistics terminology | 1 ("Regional DC — West") | 1+ systems | Telemetry with anomalies |
| **Buildings demo** | Smart building with HVAC focus | 1 ("HQ Tower A") | 1+ devices | Building system metrics |

### Step 4 — Control tower table columns

| Column | What it shows | Sortable? |
|--------|--------------|-----------|
| **Compare** | Checkbox to select sites for side-by-side comparison | No |
| **Plant** (or Site/Warehouse per industry pack) | Site name — clickable link to site detail | Yes |
| **Project** | Parent Sense project name | Yes |
| **Industry** | Industry type (manufacturing, logistics, buildings) | Yes |
| **Asset health** | Average health score across all assets (0-100) | Yes |
| **Process faults** (or Anomalies) | Count of open anomalies | Yes |
| **Critical** | Count of assets with criticality = "critical" | Yes |
| **Actions** | "Open" link + Cosmos globe icon | No |

### Step 5 — Sort the table

> 🖱️ **Action:** Click the **Asset health** column header
> ✅ **Expected:** Sites reorder by health score ascending (worst first)
> 🖱️ **Action:** Click again
> ✅ **Expected:** Sites reorder descending (best first)

### Step 6 — Filter by industry

> 🖱️ **Action:** In the **Industry (API)** text field above the table, type `logistics`
> ✅ **Expected:** Only logistics sites remain visible
> 🖱️ **Action:** Clear the field
> ✅ **Expected:** All sites return

### Step 7 — Filter by project

> 🖱️ **Action:** Use the **Project** dropdown (top-right of control tower) to select a specific project
> ✅ **Expected:** Only sites belonging to that project are shown

### Step 8 — API verification

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites" \
  | jq '.sites[] | {id, name, industry, health_score, open_anomalies, critical_assets}'
```

**Expected (after seeding demos):**
```json
{ "id": "site-scenario1-factory", "name": "Gruve Keka Plant", "industry": "manufacturing", "health_score": 45, "open_anomalies": 2, "critical_assets": 1 }
{ "id": "site-demo", "name": "Demo Plant", "industry": "manufacturing", "health_score": 64, "open_anomalies": 1, "critical_assets": 1 }
```

### Step 9 — Filter by industry via API

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites?industry=logistics" \
  | jq '.sites[] | {name, industry}'
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Table is empty | No demo data seeded | Click any demo seed button |
| Health score shows `—` | No health predictions computed yet | Open asset → run anomaly detection (triggers health scoring) |
| Sort doesn't work | Clicking inside the cell, not header | Click the column header text specifically |

---

## Scenario 4: Manufacturing Demo Seed

**Phase:** Demo
**Status:** ✅ Implemented
**Features:** Single plant, one conveyor, temperature readings with anomaly spike, automatic anomaly detection + health scoring
**Time:** ~3 min
**Real-World Context:** A conveyor belt in a packaging plant has a temperature sensor. Normal operating temperature is ~40°C. A bearing failure causes friction heating — temperature spikes to 55°C. PhysIQ detects this as a statistical anomaly and flags the asset for maintenance.

### What the demo creates

| Entity | ID | Name | Details |
|--------|----|------|---------|
| Site | `site-demo` | Demo Plant | industry: manufacturing |
| Asset | `asset-demo` | Demo Conveyor | type: conveyor, criticality: high |
| Tag | `tag-temp` | Temperature | unit: °C, data_type: float |
| Readings | 60 total | — | 59 stable readings (~40°C ± 0.5°C sinusoidal) + 1 spike at 55°C |
| Anomaly | auto-detected | — | z-score outlier on the 55°C spike |
| Health | auto-scored | — | Penalized by open anomaly |

### Step 1 — Seed the demo via UI

> 🖥️ **On Screen:** `http://localhost:3001/physiq`
> 🖱️ **Action:** Click **Manufacturing demo** button (top-right)
> ✅ **Expected:** Button shows spinner briefly, then a green notification card appears:
> "Demo data ready — Site: Demo Plant | Asset: Demo Conveyor"
> ✅ **Expected:** Control tower table now shows "Demo Plant" with health score and anomaly count

### Step 2 — Seed via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/demo/seed-anomaly" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

**Expected response:**
```json
{
  "ok": true,
  "site_id": "site-demo",
  "asset_id": "asset-demo",
  "detection": {
    "ok": true,
    "scanned_tags": 1,
    "anomalies_created": 1
  },
  "health": {
    "ok": true,
    "health_score": 64,
    "risk_bucket": "medium"
  }
}
```

### Step 3 — Verify in control tower

> 🖥️ **On Screen:** `/physiq` control tower table
> ✅ **Expected:** Row showing:
> | Plant | Industry | Asset health | Process faults | Critical |
> |-------|----------|-------------|----------------|----------|
> | Demo Plant | manufacturing | ~64 | 1 | 1 |

### Step 4 — Open the site

> 🖱️ **Action:** Click **Demo Plant** in the table
> ✅ **Expected:** Site detail page loads at `/physiq/sites/site-demo`
> ✅ **Expected:** Stats show: 1 Asset, 1 Tag, 60 Readings, 1 Open Anomaly

### Step 5 — Open the asset

> 🖱️ **Action:** Click **Demo Conveyor** in the assets list
> ✅ **Expected:** Asset detail page at `/physiq/assets/asset-demo`
> ✅ **Expected:** Temperature tag visible with latest reading
> ✅ **Expected:** Mini line chart shows stable baseline with one spike
> ✅ **Expected:** Anomaly listed with severity and z-score details

### Understanding the data

The 60 temperature readings simulate a real-world pattern:

```
Time:  T-60min  T-59min  T-58min ... T-2min   T-1min   T-0min (now)
Value: 40.0     40.1     39.8    ... 40.2     40.3     55.0  <-- SPIKE!
```

The spike at 55°C is ~15°C above the mean of ~40°C, with a standard deviation of ~0.3°C. The z-score is approximately `(55 - 40) / 0.3 = 50`, far exceeding the threshold of 2.0. This triggers an anomaly.

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| "No Sense project found" error | No project in DB | Create a project on `/sense` first (Scenario 2) |
| Demo Plant already exists (no change) | Seed is idempotent | Expected — it upserts the same data. Delete and re-seed to reset. |
| Health score different from expected | Additional anomalies from prior runs | Normal — health depends on ALL open anomalies for that asset |

---

## Scenario 5: Factory AI Co-Pilot — Scenario 1

**Phase:** Demo
**Status:** ✅ Implemented
**Features:** Two production lines, five assets, temperature + vibration series, anomaly detection, dual health scores, manufacturing industry pack
**Time:** ~10 min
**Real-World Context:** A plant manager at the Gruve Keka factory oversees two production lines. Line 1 (Packaging) runs a filler, conveyor, and packer. Line 2 (Assembly) runs a press and welder. The manager wants to know: which line is healthier? Which machines need attention? The PhysIQ agent answers these questions instantly using real sensor data.

### What Scenario 1 creates

| Entity | Details |
|--------|---------|
| **Site** | "Gruve Keka Plant" (id: `site-scenario1-factory`) — manufacturing, Pune India |
| **Line 1** | "Line 1 — Packaging" — 3 assets |
| **Line 2** | "Line 2 — Assembly" — 2 assets |
| **Filler-01** | Liquid filler, criticality: high, temp + vibration tags |
| **Conveyor-03** | Package conveyor, criticality: medium, temp tag |
| **Packer-02** | Carton packer, criticality: medium, temp + vibration tags |
| **Press-01** | Hydraulic press, criticality: high, temp + vibration tags |
| **Welder-01** | Spot welder, criticality: high, temp + vibration tags |
| **Readings** | 300+ readings across all assets with realistic baselines + spikes on Line 1 |
| **Anomalies** | Auto-detected on spiked readings |
| **Health Scores** | Computed for all 5 assets (both models) |

**Key insight:** Line 1 has lower average health than Line 2 because the filler and conveyor have temperature spikes. This simulates a real scenario where a packaging line is degrading faster than the assembly line.

### Step 1 — Seed via UI

> 🖥️ **On Screen:** `http://localhost:3001/physiq`
> 🖱️ **Action:** Click **Scenario 1: Factory co-pilot**
> ✅ **Expected:** Spinner for 3-5 seconds (creating 5 assets × 2 tags × 30+ readings each)
> ✅ **Expected:** Notification: "Demo data ready — Site: Gruve Keka Plant"
> ✅ **Expected:** Control tower shows "Gruve Keka Plant" with health score and anomaly count

### Step 2 — Seed via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/demo/seed-scenario-1-factory" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{ok, site_id, assets: (.assets | length)}'
```

**Expected:**
```json
{
  "ok": true,
  "site_id": "site-scenario1-factory",
  "assets": 5
}
```

### Step 3 — Open the factory site

> 🖱️ **Action:** Click **Gruve Keka Plant** in the control tower
> ✅ **Expected:** Site detail page with:
> - **Assets:** 5
> - **Tags:** ~10 (2 per asset: temperature + vibration)
> - **Readings:** 300+ (30-60 per asset)
> - **Open Anomalies:** 1+ (from Line 1 spikes)

### Step 4 — Compare Line 1 vs Line 2 assets

> 🖥️ **On Screen:** Site detail → Assets grid
> ✅ **Expected:** Each asset card shows:
> - Asset name and type
> - Criticality badge (high/medium)
> - Health score with color coding (green ≥80, yellow 60-79, red <60)
> - Line assignment

| Asset | Line | Expected Health | Why |
|-------|------|----------------|-----|
| Filler-01 | Line 1 | Critical (~0 feature-agg / ~21 heuristic) | Seeded spike is extreme (z-score ≈ 100 on a tight baseline) — `feature_aggregate_v1` floors at 0 |
| Conveyor-03 | Line 1 | Critical (~0 / ~21) | Same failure pattern seeded on Line 1 |
| Packer-02 | Line 1 | Critical (~0 / ~21) | Same failure pattern seeded on Line 1 |
| Press-01 | Line 2 | Low (~99) | Stable readings, no anomalies |
| Welder-01 | Line 2 | Low (~99) | Stable readings, no anomalies |

> **Note:** The control tower column surfaces the **feature-aggregate** health (primary model). On Line 1 assets this reads `0` because the seeded spike (value=58 vs baseline ≈ 40, σ ≈ 0.3) produces a z-score ≈ 100, saturating the feature-aggregate score. The `heuristic_v1` score (visible in the asset detail page's Health Models grid) is ~21 — both agree Line 1 is critical.

### Step 5 — Deep dive into Filler-01

> 🖱️ **Action:** Click **Filler-01**
> ✅ **Expected:** Asset detail page showing:

**Health Models section:**
> - **heuristic_v1:** Score and risk bucket
> - **feature_aggregate_v1:** Score, risk bucket, max_z and mean_cv features
> ✅ **Expected:** Both models shown side-by-side in a grid

**Tags section:**
> - `temperature` — latest value in °C
> - `vibration` — latest value in mm/s
> ✅ **Expected:** Each tag card shows: display name, data type, unit, current value, timestamp

**Mini charts section:**
> ✅ **Expected:** Line charts (recharts) for each tag showing 40 most recent readings
> ✅ **Expected:** Temperature chart shows stable baseline with visible spike(s)

**Anomalies section:**
> ✅ **Expected:** List of detected anomalies with severity, score, status (open), and timestamps

### Step 6 — Ask the agent about the factory

> 🖥️ **On Screen:** Back to `/physiq` → Agent panel
> 🖱️ **Action:** In **Scope** dropdown, select "Gruve Keka Plant" (or the site name)
> 🖱️ **Action:** Type `How many open anomalies?` → click **Ask**
> ✅ **Expected:** Answer like "There are 3 open anomalies for this site."

> 🖱️ **Action:** Ask `Show top risky assets`
> ✅ **Expected:** Answer listing assets sorted by health score (lowest first), e.g.:
> "Top risky assets: 1. Filler-01 (health 42, high risk) 2. Conveyor-03 (health 55, medium risk) ..."

> 🖱️ **Action:** Ask `What is average health?`
> ✅ **Expected:** Answer with a number, e.g. "Average asset health is 58.3."

### Step 7 — API verification

```bash
# Get site detail
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites/site-scenario1-factory" \
  | jq '{stats: .stats, assets: [.assets[] | {name, health_score, risk_bucket, criticality}]}'

# Agent chat (site-scoped)
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"How many open anomalies?","site_id":"site-scenario1-factory"}' \
  | jq '{answer, queryType}'
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Only 1-2 assets visible | Partial seed (interrupted) | Re-run the seed — it's idempotent |
| Health scores all null | Detection/scoring not triggered | Open each asset and click "Run anomaly detection" |
| Agent says "0 anomalies" for site | Wrong site_id in scope | Ensure the Scope dropdown matches the factory site |

---

## Scenario 6: Logistics Demo Seed

**Phase:** Demo
**Status:** ✅ Implemented
**Features:** Warehouse site with logistics terminology, conveyor/sorter assets
**Time:** ~3 min
**Real-World Context:** A regional distribution center in the western US processes 50,000 packages daily. Conveyor belts and automated sorters run 20 hours/day. A sorter motor overheating can halt the entire outbound dock. PhysIQ monitors these assets and alerts the reliability engineer before failures cascade.

### Step 1 — Seed via UI

> 🖥️ **On Screen:** `http://localhost:3001/physiq`
> 🖱️ **Action:** Click **Logistics demo**
> ✅ **Expected:** Notification appears, control tower adds "Regional DC — West"
> ✅ **Expected:** Industry pack automatically switches to **Logistics** terminology

### Step 2 — Seed via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/demo/seed-logistics" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{ok, site_id}'
```

### Step 3 — Verify terminology changed

> 🖥️ **On Screen:** Control tower table headers
> ✅ **Expected:** With logistics pack active:
> - "Plant" column → "Warehouse"
> - "Process faults" → "Anomalies" (or logistics equivalent)

### Step 4 — Open the warehouse site

> 🖱️ **Action:** Click "Regional DC — West"
> ✅ **Expected:** Site detail with logistics-style assets (conveyors, sorters, dock systems)

### Step 5 — Agent questions for logistics

> 🖱️ **Action:** Scope to the logistics site → Ask `Show top risky assets`
> ✅ **Expected:** Answer listing warehouse equipment ranked by health

---

## Scenario 7: Buildings Demo Seed

**Phase:** Demo
**Status:** ✅ Implemented
**Features:** Smart building with HVAC assets, buildings terminology
**Time:** ~3 min
**Real-World Context:** A corporate headquarters tower has 40 floors of HVAC zones. The facilities manager wants to know: which floor's air handling unit is consuming the most energy? Is the chiller on the roof showing early signs of refrigerant leak (temperature anomaly)? PhysIQ tracks all building systems as "assets" with energy, temperature, and humidity tags.

### Step 1 — Seed via UI

> 🖥️ **On Screen:** `http://localhost:3001/physiq`
> 🖱️ **Action:** Click **Buildings demo**
> ✅ **Expected:** "HQ Tower A" appears in control tower
> ✅ **Expected:** Industry pack switches to **Buildings**

### Step 2 — Seed via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/demo/seed-buildings" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{ok, site_id}'
```

### Step 3 — Verify buildings terminology

> ✅ **Expected:** With buildings pack:
> - "Plant" → "Campus" or "Building"
> - "Machine" → "Device" or "System"
> - "Line" → "Floor" or "Zone"

### Step 4 — Open the building site

> 🖱️ **Action:** Click "HQ Tower A"
> ✅ **Expected:** Building systems visible as assets (HVAC units, chillers, elevators)

---

## Scenario 8: Industry Pack Selection & Terminology

**Phase:** Configuration
**Status:** ✅ Implemented
**Features:** 5 industry presets, terminology mapping, KPI labels, A-model stages
**Time:** ~5 min
**Real-World Context:** A single Gruveon deployment serves multiple business units. The manufacturing team sees "Plants, Machines, Lines" while the facilities team sees "Buildings, Devices, Floors" — same data model, different language. Industry packs make PhysIQ feel native to each team's domain.

### The 5 Industry Packs

| Pack | Site Term | Asset Term | Line Term | Batch Unit |
|------|-----------|------------|-----------|------------|
| **Manufacturing** | Plant | Machine | Line | Batch |
| **Logistics** | Warehouse | System | Zone | Shipment |
| **Buildings** | Campus | Device | Floor | Interval |
| **Healthcare** | Facility | Equipment | Ward | Session |
| **Energy** | Station | Unit | Feeder | Interval |

### Step 1 — List all packs via API

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/industry-packs" \
  | jq '.packs[] | {pack_id, label, terminology}'
```

**Expected:**
```json
{ "pack_id": "manufacturing", "label": "Manufacturing", "terminology": { "site": "Plant", "asset": "Machine", "line": "Line", "batch_unit": "Batch" } }
{ "pack_id": "logistics", "label": "Logistics & Warehousing", "terminology": { "site": "Warehouse", "asset": "System", "line": "Zone", "batch_unit": "Shipment" } }
{ "pack_id": "buildings", "label": "Smart Buildings & Campuses", "terminology": { "site": "Campus", "asset": "Device", "line": "Floor", "batch_unit": "Interval" } }
{ "pack_id": "healthcare", "label": "Healthcare & Labs", "terminology": { "site": "Facility", "asset": "Equipment", "line": "Ward", "batch_unit": "Session" } }
{ "pack_id": "energy", "label": "Energy & Utilities", "terminology": { "site": "Station", "asset": "Unit", "line": "Feeder", "batch_unit": "Interval" } }
```

### Step 2 — Change pack via UI

> 🖥️ **On Screen:** `/physiq` → **Industry pack (terminology)** dropdown
> 🖱️ **Action:** Change from "Manufacturing" to "Logistics"
> ✅ **Expected:** Below the dropdown, terminology hint changes: "Plant . Machine . Line" → "Warehouse . System . Zone"
> ✅ **Expected:** Control tower column headers update to match new terminology

### Step 3 — Change pack via API

```bash
# Get current pack
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/projects/$PROJECT_ID/industry-pack" | jq '.pack.pack_id'

# Change to healthcare
curl -s -X PATCH "http://localhost:4001/v1/physiq/projects/$PROJECT_ID/industry-pack" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"pack_id":"healthcare"}' | jq '.pack.terminology'
# Expected: {"site":"Facility","asset":"Equipment","line":"Ward","batch_unit":"Session"}
```

### Step 4 — Verify pack persists on refresh

> 🖱️ **Action:** Refresh the page (Ctrl+Shift+R)
> ✅ **Expected:** Pack dropdown still shows the selected pack (stored in project config)

---

## Scenario 9: Site Detail — Assets, Stats, Metadata

**Phase:** Drill-Down
**Status:** ✅ Implemented
**Features:** Site stats bar, assets grid with health/risk, Orbit agent configuration
**Time:** ~5 min
**Real-World Context:** The plant manager clicks into a specific factory to see all machines at a glance. The stats bar gives an instant overview: 5 assets, 10 sensors, 300 readings, 2 open anomalies. Each asset card shows its health score with color coding — red assets need immediate attention.

### Step 1 — Navigate to a site

> 🖥️ **On Screen:** `/physiq` → control tower
> 🖱️ **Action:** Click any site name (e.g., "Gruve Keka Plant")
> ✅ **Expected:** Page loads at `/physiq/sites/<siteId>`

### Step 2 — Review the stats bar

> ✅ **Expected:** 4 stat cards across the top:
> | Stat | Icon | What it counts |
> |------|------|---------------|
> | **Assets** | HardDrive | Total machines/devices at this site |
> | **Tags** | Tag | Total sensor signals across all assets |
> | **Readings** | BarChart | Total time-series data points ingested |
> | **Open Anomalies** | AlertTriangle | Currently unresolved anomalies |

### Step 3 — Review the assets grid

> ✅ **Expected:** Asset cards in a 2-column grid, each showing:
> - **Name** (clickable link to asset detail)
> - **Asset type** (conveyor, filler, press, etc.)
> - **External ID** (if set)
> - **Criticality** badge (low/medium/high/critical)
> - **Health score** with color: green (≥80), yellow (60-79), orange (40-59), red (<40)
> - **Risk bucket** text

### Step 4 — API verification

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites/site-scenario1-factory" \
  | jq '{site: {name: .site.name, industry: .site.industry}, stats: .stats, asset_count: (.assets | length)}'
```

**Expected:**
```json
{
  "site": { "name": "Gruve Keka Plant", "industry": "manufacturing" },
  "stats": { "assets": 5, "tags": 10, "readings": 300, "open_anomalies": 2 },
  "asset_count": 5
}
```

---

## Scenario 10: Asset Detail — Tags, Sparklines, Health, Anomalies

**Phase:** Asset Intelligence
**Status:** ✅ Implemented
**Features:** Dual health models, tag cards with latest values, recharts mini line charts, anomaly list, activity timeline
**Time:** ~10 min
**Real-World Context:** A maintenance technician opens the Filler-01 machine page on their tablet. They see two health scores (heuristic says 45, feature-aggregate says 38 — both agree it's at risk). The temperature sparkline shows a clear upward trend over the last hour. Three anomalies are listed — the latest one flagged 10 minutes ago. They decide to schedule maintenance before the next shift.

### Step 1 — Navigate to an asset

> 🖥️ **On Screen:** Site detail page → assets grid
> 🖱️ **Action:** Click an asset name (e.g., "Filler-01")
> ✅ **Expected:** Page loads at `/physiq/assets/<assetId>`

### Step 2 — Review the layout

The asset page has these sections from top to bottom:

| Section | What it shows |
|---------|--------------|
| **Header** | Asset name, type, external ID, criticality badge |
| **Health Models** | Side-by-side cards for heuristic_v1 and feature_aggregate_v1 |
| **Stats** | Tags count, Readings count, Open Anomalies count |
| **Latest Tag Values** | Card per tag with current reading + "Run anomaly detection" button |
| **Activity & Automations** | Timeline of events (anomalies detected, health changes, workflow runs) |
| **Recent Trend** | Recharts mini line chart per tag (last 40 readings) |
| **Anomalies** | List of all detected anomalies with severity, score, status |

### Step 3 — Understand the health models

> ✅ **Expected:** Health Models section shows 1-2 cards:

**Heuristic v1 card:**
> - Health score (0-100) with color
> - Risk bucket (low/medium/high/critical)
> - Always available (works with any amount of data)

**Feature Aggregate v1 card:**
> - Health score (0-100) with color
> - Risk bucket
> - **max_z:** Highest z-score across all tags (how extreme the worst anomaly is)
> - **mean_cv:** Average coefficient of variation across tags (overall signal stability)
> - Only appears when ≥20 readings exist per tag

### Step 4 — Review tag cards

> ✅ **Expected:** Each tag shows:
> - **Display name** (e.g., "Temperature")
> - **Data type** (float/integer/string)
> - **Tag key** (e.g., `temperature`)
> - **PhysIQ meta badges** (e.g., `source_bridge: mqtt`, `edge_tier: gateway` — if set)
> - **Current value** with unit (e.g., "42.5 °C")
> - **Timestamp** of latest reading

### Step 5 — Review mini sparkline charts

> ✅ **Expected:** One line chart per tag, showing last 40 readings
> ✅ **Expected:** X-axis = timestamps, Y-axis = values
> ✅ **Expected:** Anomalous spikes are visually obvious as sharp peaks
> 🖱️ **Action:** Hover over data points
> ✅ **Expected:** Tooltip shows exact timestamp and value

### Step 6 — Review anomalies list

> ✅ **Expected:** Each anomaly shows:
> - **Severity** (low/medium/high/critical)
> - **Score** (z-score value)
> - **Type** (e.g., "z_score_outlier")
> - **Status** (open/resolved)
> - **Timestamps** (start and end)
> - **Details** (JSON with tag_key, z_score, mean, stddev, threshold)

### Step 7 — API verification

```bash
# Asset detail
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo" \
  | jq '{
    name: .asset.name,
    stats: .stats,
    health: .latest_prediction,
    models: [.predictions_by_model[] | {model_name, health_score, risk_bucket}],
    tags: [.tags[] | {tag_key, unit, latest_value: .latest.value}],
    anomalies: [.anomalies[] | {severity, score, status}]
  }'

# Time-series readings
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo/readings?limit=40" \
  | jq '.series[] | {tag_key, points_count: (.points | length), last_point: .points[-1]}'

# Timeline
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo/timeline?limit=10" \
  | jq '.entries[] | {entry_type, title, created_at}'
```

---

## Scenario 11: Run Anomaly Detection (Z-Score)

**Phase:** Predictive AI
**Status:** ✅ Implemented
**Features:** Per-tag z-score analysis, automatic anomaly creation, severity classification
**Time:** ~3 min
**Real-World Context:** Every 5 minutes, the anomaly detection engine scans each asset's recent readings. For each sensor tag, it calculates the mean and standard deviation of the last 40 readings. Any reading more than 2 standard deviations from the mean is flagged as an anomaly. A reading at 3+ std devs is "high" severity; 4+ is "critical".

### How z-score detection works

```
For each tag on the asset:
  1. Fetch last 40 readings
  2. Calculate mean (μ) and standard deviation (σ)
  3. For each reading: z = |value - μ| / σ
  4. If z > 2.0: create anomaly with severity based on z magnitude
     - z > 4.0 → critical
     - z > 3.0 → high
     - z > 2.0 → medium
```

### Step 1 — Trigger detection via UI

> 🖥️ **On Screen:** Asset detail page (e.g., `/physiq/assets/asset-demo`)
> 🖱️ **Action:** Click **Run anomaly detection** button (in the tags section)
> ✅ **Expected:** Button shows spinner "Running..."
> ✅ **Expected:** After 1-2 seconds, anomaly list refreshes with any new detections
> ✅ **Expected:** Health scores also update (detection triggers health scoring automatically)

### Step 2 — Trigger detection via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/assets/asset-demo/detect-anomalies" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

**Expected:**
```json
{
  "ok": true,
  "scanned_tags": 1,
  "anomalies_created": 1
}
```

> `anomalies_created: 0` on repeat runs is normal — the same anomaly won't be re-created if it already exists.

### Step 3 — Verify anomaly details

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo" \
  | jq '.anomalies[] | {severity, score, status, type: .anomaly_type, details: (.details_json | fromjson)}'
```

**Expected anomaly detail:**
```json
{
  "severity": "high",
  "score": 50.2,
  "status": "open",
  "type": "z_score_outlier",
  "details": {
    "tag_key": "temperature",
    "z_score": 50.2,
    "value": 55.0,
    "mean": 40.1,
    "stddev": 0.3,
    "threshold": 2.0
  }
}
```

---

## Scenario 12: Score Health (Dual Models)

**Phase:** Predictive AI
**Status:** ✅ Implemented
**Features:** Heuristic v1 + Feature Aggregate v1 side-by-side, stored predictions, risk bucketing
**Time:** ~3 min
**Real-World Context:** Two models scoring the same asset gives the maintenance team confidence. If both models agree the asset is "high risk", the recommendation is strong. If they disagree, the team investigates further — perhaps the heuristic is penalizing a resolved anomaly that hasn't been closed yet.

### Step 1 — Score health via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/assets/asset-demo/score-health" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

**Expected:**
```json
{
  "ok": true,
  "health_score": 64,
  "risk_bucket": "medium",
  "prev_score": null,
  "score_improved": false
}
```

### Step 2 — View both models on asset page

> 🖥️ **On Screen:** Asset detail → Health Models section
> ✅ **Expected:** Two cards side-by-side:

| Model | Score | Risk | Extra Info |
|-------|-------|------|-----------|
| heuristic_v1 | ~64 | medium | Based on anomaly penalties + variability |
| feature_aggregate_v1 | ~55 | medium | Shows max_z and mean_cv features |

### Step 3 — API: see both models

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo" \
  | jq '.predictions_by_model[] | {model_name, health_score, risk_bucket}'
```

**Expected:**
```json
{ "model_name": "heuristic_v1", "health_score": 64, "risk_bucket": "medium" }
{ "model_name": "feature_aggregate_v1", "health_score": 55, "risk_bucket": "medium" }
```

---

## Scenario 13: PhysIQ Agent — Deterministic Q&A

**Phase:** Agent
**Status:** ✅ Implemented
**Features:** 5 query templates, pure SQL answers (no hallucinations), site-scoped or global
**Time:** ~5 min
**Real-World Context:** The plant manager asks the PhysIQ agent: "How many open anomalies?" Instead of using an LLM that might hallucinate, PhysIQ runs an exact SQL query: `SELECT COUNT(*) FROM sense_asset_anomalies WHERE status = 'open'` and returns the precise answer. This is critical in industrial settings where wrong numbers could cause incorrect maintenance decisions.

### The 5 Question Templates

| Question Pattern | What It Answers | Query Type |
|-----------------|----------------|------------|
| "How many sites?" | Total site count (global or project-scoped) | aggregate |
| "How many open anomalies?" | Count of open anomalies | aggregate |
| "Show top risky assets" | Top 5 assets by lowest health score | aggregate |
| "What is average health?" | Mean health score across all scored assets | aggregate |
| Anything else | Suggests available question templates | explore |

### Step 1 — Ask from the UI

> 🖥️ **On Screen:** `/physiq` → PhysIQ Agent panel
> 🖱️ **Action:** Leave Scope as "All sites" (or select a specific site)
> 🖱️ **Action:** Type `How many open anomalies?` → click **Ask**
> ✅ **Expected:** Answer appears below: "There are N open anomalies." (exact number from SQL)
> ✅ **Expected:** Mode indicator shows "Mode: Deterministic PhysIQ"

### Step 2 — Use quick-question buttons

> 🖥️ **On Screen:** Below the question input, 3 suggestion chips:
> - "How many open anomalies?"
> - "Show top risky assets"
> - "What is average health?"
> 🖱️ **Action:** Click any chip
> ✅ **Expected:** Question auto-fills and sends immediately

### Step 3 — Test all patterns via API

```bash
# Site count
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"How many sites?"}' | jq '{answer, queryType}'

# Open anomalies
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"How many open anomalies?"}' | jq '{answer, queryType}'

# Top risky assets
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"Show top risky assets"}' | jq '{answer, queryType}'

# Average health
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is average health?"}' | jq '{answer, queryType}'

# Fallback (unknown question)
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is the meaning of life?"}' | jq '{answer, queryType}'
# Expected: queryType = "explore", answer suggests available templates
```

---

## Scenario 14: PhysIQ Agent — Site-Scoped Questions

**Phase:** Agent
**Status:** ✅ Implemented
**Features:** `site_id` parameter filters all queries to a single site
**Time:** ~3 min
**Real-World Context:** The logistics manager only cares about their warehouse, not the manufacturing plant across town. By scoping the agent to "Regional DC — West", all answers are filtered to that site only.

### Step 1 — Scope to a site in UI

> 🖥️ **On Screen:** `/physiq` → Agent panel → **Scope** dropdown
> 🖱️ **Action:** Select a specific site (e.g., "Gruve Keka Plant")
> 🖱️ **Action:** Ask `How many open anomalies?`
> ✅ **Expected:** Answer reflects only that site's anomalies (not global total)

### Step 2 — API with site_id

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/agent/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"Show top risky assets","site_id":"site-scenario1-factory"}' \
  | jq '{answer, queryType}'
# Expected: Lists only Gruve Keka Plant assets
```

---

## Scenario 15: Orbit Agent / Embed Setup

**Phase:** Agent
**Status:** ⚠️ Partial (platform supports it; requires Orbit agent configured)
**Features:** One-click agent enable, API key generation, embed script
**Time:** ~5 min
**Real-World Context:** A machine operator needs a chat widget embedded in their factory HMI (Human-Machine Interface) screen. The Orbit agent is configured once, an API key is generated, and a `<script>` tag is pasted into the HMI web panel. The operator can now ask "Is press-01 healthy?" directly from the factory floor.

### Step 1 — Navigate to site agent settings

> 🖥️ **On Screen:** `/physiq/sites/<siteId>` → scroll to "Orbit Agent" section
> ✅ **Expected:** Agent dropdown, Enable button, workflow ID fields, embed script area

### Step 2 — Enable Ask Agent (one-click)

> 🖱️ **Action:** Click **Enable Ask Agent**
> ✅ **Expected:** Agent is created/configured, API key generated, embed script appears

### Step 3 — Generate API key

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/sites/site-scenario1-factory/generate-agent-key" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{api_key, key_id}'
```

### Step 4 — Get agent settings

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites/site-scenario1-factory/agent-settings" | jq .
```

---

## Scenario 16: Workflow Templates — List & Install

**Phase:** Actions
**Status:** ✅ Implemented
**Features:** 3 curated workflow templates, one-click install, workflow ID returned for linking
**Time:** ~5 min
**Real-World Context:** When a compressor at a gas station shows anomalous vibration, PhysIQ detects it. But detection alone isn't enough — the maintenance team needs a work order. Workflow templates bridge this gap: "When PhysIQ detects an anomaly, create a ticket in our CMMS system." The template is installed once; every future anomaly triggers it automatically.

### The 3 Templates

| Template | ID | Triggers | What it does |
|----------|-----|----------|-------------|
| **Log PhysIQ anomaly** | `physiq-anomaly-log` | ANOMALY | Logs anomaly events (site, asset, severity) |
| **Log health degradation** | `physiq-health-log` | HEALTH_DEGRADED | Logs when health score drops |
| **Unified PhysIQ events** | `physiq-unified-log` | ANOMALY + HEALTH_DEGRADED | Single workflow for both event types |

### Step 1 — View templates in UI

> 🖥️ **On Screen:** `/physiq` → "Gruveon workflow templates (PhysIQ)" section
> ✅ **Expected:** 3 template cards, each showing:
> - Template name and description
> - TRIGGERS badge (ANOMALY, HEALTH_DEGRADED, or both)
> - **Install** button

### Step 2 — Install a template via UI

> 🖱️ **Action:** Click **Install** on "Log PhysIQ anomaly"
> ✅ **Expected:** Button briefly shows spinner
> ✅ **Expected:** Success message: "Installed! Workflow ID: <uuid>"
> ✅ **Expected:** Button changes to **Open workflow** (link to `/workflows/<id>`)

### Step 3 — List templates via API

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/workflow-templates" \
  | jq '.templates[] | {id, workflow_name, triggers}'
```

### Step 4 — Install via API

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/workflow-templates/physiq-anomaly-log/install" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{ok, workflow_id, template_id, triggers}'
```

**Expected:**
```json
{
  "ok": true,
  "workflow_id": "<uuid>",
  "template_id": "physiq-anomaly-log",
  "triggers": ["anomaly"]
}
```

> **Next step:** Paste the workflow_id into the site's agent settings (Scenario 15) under "Workflow IDs on anomaly" so that future anomalies automatically trigger this workflow.

---

## Scenario 17: Asset Timeline — Event Tracking

**Phase:** Actions
**Status:** ✅ Implemented
**Features:** Chronological event log per asset, links to workflow runs
**Time:** ~3 min
**Real-World Context:** An auditor reviewing a machine failure wants to see the complete history: When was the anomaly first detected? When did the health score drop? Was a workflow triggered? Who was notified? The asset timeline answers all these questions in chronological order.

### Step 1 — View timeline in UI

> 🖥️ **On Screen:** Asset detail page → "Activity and automations" section
> ✅ **Expected:** Timeline entries showing events:
> - "Anomaly detected" entries (from `onPhysiqAnomalyCreated`)
> - "Health changed" entries (from `onPhysiqHealthChanged`)
> - Workflow run links (if installed)

### Step 2 — API verification

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo/timeline?limit=10" \
  | jq '.entries[] | {entry_type, title, created_at}'
```

**Expected:**
```json
{ "entry_type": "anomaly_detected", "title": "Anomaly detected: high severity (z=50.2)", "created_at": "2026-04-07T..." }
{ "entry_type": "health_changed", "title": "Health scored: 64 (medium risk)", "created_at": "2026-04-07T..." }
```

---

## Scenario 18: Batch Ingestion — Sites

**Phase:** Data Ingestion
**Status:** ✅ Implemented
**Features:** Upsert multiple sites in one API call
**Time:** ~3 min
**Real-World Context:** An IoT platform integration sends a nightly sync of all 50 factory locations. The batch API creates new sites and updates existing ones in a single request — no need for individual API calls per site.

### Step 1 — Create sites in batch

```bash
PROJECT_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects" | jq -r '.projects[0].id')

curl -s -X POST "http://localhost:4001/v1/physiq/sites/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"project_id\": \"$PROJECT_ID\",
    \"sites\": [
      {\"id\": \"site-batch-1\", \"name\": \"Chicago Plant\", \"industry\": \"manufacturing\", \"location\": \"Chicago, IL\"},
      {\"id\": \"site-batch-2\", \"name\": \"Dallas Warehouse\", \"industry\": \"logistics\", \"location\": \"Dallas, TX\"},
      {\"id\": \"site-batch-3\", \"name\": \"NYC Office Tower\", \"industry\": \"buildings\", \"location\": \"New York, NY\"}
    ]
  }" | jq .
```

**Expected:** `{"ok": true}`

### Step 2 — Verify sites created

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites" \
  | jq '.sites[] | select(.id | startswith("site-batch")) | {id, name, industry}'
```

---

## Scenario 19: Batch Ingestion — Assets

**Phase:** Data Ingestion
**Status:** ✅ Implemented
**Features:** Upsert multiple assets to a site in one call
**Time:** ~3 min

### Step 1 — Create assets in batch

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/assets/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-batch-1",
    "assets": [
      {"id": "asset-pump-1", "name": "Pump Station A", "asset_type": "pump", "criticality": "high"},
      {"id": "asset-pump-2", "name": "Pump Station B", "asset_type": "pump", "criticality": "medium"},
      {"id": "asset-comp-1", "name": "Compressor C1", "asset_type": "compressor", "criticality": "critical"}
    ]
  }' | jq .
```

**Expected:** `{"ok": true}`

---

## Scenario 20: Batch Ingestion — Readings

**Phase:** Data Ingestion
**Status:** ✅ Implemented
**Features:** Time-series data ingest, auto-creates tags on first reading, tag metadata
**Time:** ~5 min
**Real-World Context:** A SCADA system exports CSV files every minute with readings from 200 sensors. The batch readings API ingests all 200 readings in a single POST, auto-creates any new tags it hasn't seen before, and stores everything with microsecond timestamps.

### Step 1 — Ingest readings

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/readings/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-batch-1",
    "readings": [
      {"asset_external_id": "asset-pump-1", "tag_key": "pressure", "ts": "2026-04-07T10:00:00Z", "value": 45.2, "tag_metadata": {"unit": "PSI", "data_type": "float"}},
      {"asset_external_id": "asset-pump-1", "tag_key": "pressure", "ts": "2026-04-07T10:01:00Z", "value": 45.5},
      {"asset_external_id": "asset-pump-1", "tag_key": "pressure", "ts": "2026-04-07T10:02:00Z", "value": 46.1},
      {"asset_external_id": "asset-pump-1", "tag_key": "temperature", "ts": "2026-04-07T10:00:00Z", "value": 72.3, "tag_metadata": {"unit": "F", "data_type": "float"}},
      {"asset_external_id": "asset-pump-1", "tag_key": "temperature", "ts": "2026-04-07T10:01:00Z", "value": 72.8},
      {"asset_external_id": "asset-pump-1", "tag_key": "temperature", "ts": "2026-04-07T10:02:00Z", "value": 73.1}
    ]
  }' | jq .
```

**Expected:** `{"ok": true, "written": 6}`

> **Note:** `asset_external_id` matches the `id` field from the assets batch. Tags are auto-created on first encounter. `tag_metadata` is merged into the tag record.

---

## Scenario 21: MQTT Bridge Ingest

**Phase:** Physical AI
**Status:** ✅ Implemented
**Features:** MQTT gateway normalizer, auto-tags with `source_bridge: mqtt`, `edge_tier: gateway`, `origin: edge`
**Time:** ~3 min
**Real-World Context:** An MQTT broker on the factory floor collects sensor data from PLCs. A lightweight gateway service subscribes to topics like `factory/line1/filler01/temperature` and forwards readings to PhysIQ's MQTT bridge endpoint. PhysIQ automatically tags each reading with its edge origin, so the operations team can trace data provenance.

### Step 1 — Send MQTT bridge payload

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/bridge/mqtt" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-batch-1",
    "messages": [
      {"asset_external_id": "asset-pump-1", "tag_key": "vibration", "ts": "2026-04-07T10:05:00Z", "value": 2.8},
      {"asset_external_id": "asset-pump-1", "tag_key": "vibration", "ts": "2026-04-07T10:06:00Z", "value": 3.1}
    ]
  }' | jq .
```

**Expected:**
```json
{
  "ok": true,
  "written": 2,
  "bridge": "mqtt"
}
```

### Step 2 — Verify edge metadata

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-pump-1" \
  | jq '.tags[] | select(.tag_key == "vibration") | .physiq_meta'
# Expected: {"source_bridge": "mqtt", "edge_tier": "gateway"}
```

---

## Scenario 22: OPC-UA Bridge Ingest

**Phase:** Physical AI
**Status:** ✅ Implemented
**Features:** OPC-UA gateway normalizer, auto-tags with `source_bridge: opcua`
**Time:** ~3 min
**Real-World Context:** OPC-UA is the industrial standard for machine-to-machine communication. A CNC machine exposes its spindle speed, tool wear, and coolant temperature via OPC-UA nodes. PhysIQ's OPC-UA bridge accepts these readings with the same format as MQTT, but tags them with `source_bridge: opcua` for traceability.

### Step 1 — Send OPC-UA bridge payload

```bash
curl -s -X POST "http://localhost:4001/v1/physiq/bridge/opcua" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-batch-1",
    "readings": [
      {"asset_external_id": "asset-comp-1", "tag_key": "discharge_pressure", "ts": "2026-04-07T10:10:00Z", "value": 120.5},
      {"asset_external_id": "asset-comp-1", "tag_key": "discharge_pressure", "ts": "2026-04-07T10:11:00Z", "value": 121.0}
    ]
  }' | jq .
```

**Expected:**
```json
{
  "ok": true,
  "written": 2,
  "bridge": "opcua"
}
```

---

## Scenario 23: Cosmos — Industries & Planets

**Phase:** 3D Visualization
**Status:** ✅ Implemented
**Features:** Industry taxonomy, planet grouping with visual branding, site coordinates
**Time:** ~5 min
**Real-World Context:** A board-level executive opens the Cosmos 3D view and sees the company's operations as planets in space. The yellow "Manufacturing" planet has 12 factories orbiting it. The blue "Logistics" planet has 8 warehouses. Clicking a planet zooms in to see individual sites with health-coded colors. This is the "strategy game" view of operations.

### Step 1 — Get industries

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/industries" \
  | jq '.industries[] | {pack_id, label, site_count, asset_count}'
```

**Expected (after seeding all demos):**
```json
{ "pack_id": "manufacturing", "label": "Manufacturing", "site_count": 2, "asset_count": 6 }
{ "pack_id": "logistics", "label": "Logistics & Warehousing", "site_count": 1, "asset_count": 1 }
{ "pack_id": "buildings", "label": "Smart Buildings & Campuses", "site_count": 1, "asset_count": 1 }
```

### Step 2 — Get planets with visual branding

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/planets" \
  | jq '.planets[] | {name, emoji, color, sites_count, avg_health, open_anomalies}'
```

**Expected:**
```json
{ "name": "Manufacturing", "emoji": "🏭", "color": "#eab308", "sites_count": 2, "avg_health": 55, "open_anomalies": 3 }
{ "name": "Logistics", "emoji": "📦", "color": "#3b82f6", "sites_count": 1, "avg_health": 60, "open_anomalies": 1 }
{ "name": "Buildings", "emoji": "🏢", "color": "#22c55e", "sites_count": 1, "avg_health": 70, "open_anomalies": 0 }
```

### Planet Visual Branding

| Industry | Emoji | Color | Hex |
|----------|-------|-------|-----|
| Manufacturing | 🏭 | Yellow | `#eab308` |
| Logistics | 📦 | Blue | `#3b82f6` |
| Buildings | 🏢 | Green | `#22c55e` |
| Healthcare | 🏥 | Pink | `#ec4899` |
| Energy | ⚡ | Orange | `#f97316` |

### Step 3 — Get sites for a planet

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/planets/manufacturing/sites" \
  | jq '.sites[] | {id, name, lat, lng, health_score, open_anomalies}'
```

---

## Scenario 24: Cosmos — Site Layout & Live State

**Phase:** 3D Visualization
**Status:** ✅ Implemented
**Features:** 3D asset positions (hashed), live health/anomaly state polling
**Time:** ~5 min

### Step 1 — Get site layout (3D positions)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/sites/site-scenario1-factory/layout" \
  | jq '{site: .site.name, lines: [.lines[].name], assets: [.assets[] | {name, position, health_score, risk_bucket}]}'
```

**Expected:** Each asset has a deterministic `position: {x, y, z}` for 3D rendering.

### Step 2 — Get live site state

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/sites/site-scenario1-factory/state" \
  | jq '{ts: .ts, assets: [.assets[] | {asset_id, health_score, risk_bucket}], anomaly_count: (.anomalies | length)}'
```

> **Polling:** The Cosmos 3D client polls this endpoint every 5-30 seconds to animate health changes and anomaly effects.

### Step 3 — Filter state changes since a timestamp

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/sites/site-scenario1-factory/state?since=2026-04-07T00:00:00Z" \
  | jq '.anomalies | length'
# Returns only anomalies created/updated since the given timestamp
```

---

## Scenario 25: Site Compare / Multi-Select

**Phase:** Control Tower
**Status:** ✅ Implemented
**Features:** Checkbox comparison of 2-4 sites side-by-side
**Time:** ~3 min
**Real-World Context:** The regional VP compares 3 factories: Chicago is running at 90% health, Dallas at 65%, and Houston at 45%. The side-by-side view immediately shows Houston needs attention. They click through to Houston's site detail to investigate.

### Step 1 — Select sites for comparison

> 🖥️ **On Screen:** `/physiq` → control tower table
> 🖱️ **Action:** Check the **Compare** checkbox on 2-4 sites
> ✅ **Expected:** A comparison grid appears below the table showing selected sites side-by-side
> ✅ **Expected:** Each comparison card shows: site name, industry, health score, anomaly count, critical assets

### Step 2 — Deselect to remove

> 🖱️ **Action:** Uncheck a site's Compare checkbox
> ✅ **Expected:** That site's card disappears from the comparison grid
> ✅ **Expected:** Grid adjusts: 1-col on mobile, 2-col on tablet, up to 4-col on desktop

---

## Scenario 26: Tag Metadata — PATCH & PhysIQ Facets

**Phase:** Connector Metadata
**Status:** ✅ Implemented
**Features:** Update tag metadata, PhysIQ standard keys (modality, edge_tier, uplink_policy, source_bridge)
**Time:** ~3 min
**Real-World Context:** An integration engineer adds metadata to a vibration sensor tag: `modality: vibration`, `edge_tier: mcu`, `uplink_policy: on_threshold`. This tells PhysIQ that this tag comes from an MCU-class edge device and only sends data when a threshold is exceeded — so gaps in the reading timeline are expected (not data loss).

### Step 1 — PATCH tag metadata

```bash
# Get a tag ID first
TAG_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo" \
  | jq -r '.tags[0].id')

curl -s -X PATCH "http://localhost:4001/v1/physiq/assets/asset-demo/tags/$TAG_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"metadata_patch": {"modality": "thermal", "edge_tier": "gateway", "uplink_policy": "periodic"}}' \
  | jq '{success, physiq_meta}'
```

**Expected:**
```json
{
  "success": true,
  "physiq_meta": {
    "modality": "thermal",
    "edge_tier": "gateway",
    "uplink_policy": "periodic"
  }
}
```

### PhysIQ Standard Tag Keys

| Key | Values | Meaning |
|-----|--------|---------|
| `modality` | thermal, vibration, pressure, humidity, flow, current, voltage | Physical measurement type |
| `edge_tier` | mcu, gateway, gpu, cloud | Processing tier of the sensor |
| `uplink_policy` | periodic, on_threshold, on_change, continuous | When data is sent |
| `source_bridge` | mqtt, opcua, modbus, http | Communication protocol |

---

## Scenario 27: CI — Accuracy & Edge Smoke Tests

**Phase:** Quality
**Status:** ✅ Implemented
**Features:** Automated regression tests for deterministic agent, edge gateway validation
**Time:** ~3 min

### Step 1 — Run accuracy tests

```bash
cd apps/api
pnpm physiq:accuracy
```

**Expected output:**
```
PhysIQ accuracy report:
  site_count_global: PASS
  open_anomalies_global: PASS
  top_risky_scoped: PASS
  avg_health_scoped: PASS
  fallback_help: PASS
Overall: 5/5 PASS
```

### Step 2 — Run edge smoke tests

```bash
pnpm physiq:edge-smoke
```

**Expected output:** Report showing MQTT bridge ingest, anomaly detection on edge data, and edge origin tracking all passing.

### What these tests validate

| Test | What it checks |
|------|---------------|
| `site_count_global` | Agent site-count answer matches `SELECT COUNT(*)` |
| `open_anomalies_global` | Agent anomaly-count answer matches SQL |
| `top_risky_scoped` | Agent risk ranking matches `ORDER BY health_score ASC` |
| `avg_health_scoped` | Agent average matches `SELECT AVG()` within 0.05 tolerance |
| `fallback_help` | Unknown questions get explore-type help response |
| Edge smoke | MQTT readings ingested, anomalies detected, `origin: edge` tracked |

---

## Scenario 28: Edge Origin + Cloud Rescore

**Phase:** Edge AI
**Status:** ⚠️ Partial
**Features:** Readings ingested via MQTT/OPC-UA carry `origin: edge` in raw_json; anomalies store origin metadata
**Time:** ~5 min
**Real-World Context:** A vibration sensor on a remote pump station runs a lightweight anomaly model on-device (edge). It flags a reading as anomalous. PhysIQ receives this reading via MQTT, runs its own z-score model (cloud), and stores both the edge flag and cloud rescore result. If they agree, confidence is high. If they disagree, the data quality team investigates.

### Step 1 — Run edge smoke test

```bash
pnpm physiq:edge-smoke
```

### Step 2 — Verify edge origin in readings

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/assets/asset-demo/readings?limit=5" \
  | jq '.series[0].points[-1]'
# If ingested via MQTT bridge, raw_json should contain {"origin": "edge"}
```

---

## Scenario 29: Cross-Industry Pack Switching

**Phase:** Enterprise
**Status:** ✅ Implemented
**Features:** Switch packs without breaking existing data; terminology + KPI labels update live in the control tower; pack persists on `sense_projects.config.physiq_pack`
**Time:** ~5 min
**Real-World Context:** A Gruveon tenant runs one deployment across a plant in Pune, a warehouse in Mumbai, and a hospital lab in Bangalore. Each team wants to see their own language on the same underlying data model. Switching the project's industry pack re-labels the UI (Plant→Facility, Machine→Equipment, Line→Ward, etc.) without migrating a single row of data.

### Pre-requisites

- At least one Sense project exists. If you have no sites yet, click **Manufacturing demo** on `/physiq` first so the control tower has rows to observe labels on.
- You are logged in as the primary user.

### Step 1 — Switch from Manufacturing to Healthcare via UI

> 🖥️ **On Screen:** Open `/physiq`
> 🖱️ **Action:** In the configuration card under the header, pick your project in the **Sense project** dropdown, then change the **Industry pack (terminology)** dropdown from "Manufacturing" to "Healthcare & Labs".
> ✅ **Expected:** The small grey hint line under the dropdown updates to `Facility · Equipment · Ward` (the "Saving…" indicator appears briefly while the PATCH call lands).
> ✅ **Expected:** The control tower table's **Site** column header becomes **Facility**.
> ✅ **Expected:** The KPI column headers update — **Health** → **Equipment health**, **Anomalies** → **Deviations**.
> ✅ **Expected:** Existing sites remain in the table (no row count change) — only the labels changed, underlying `sense_sites` rows are untouched.
> ✅ **Expected:** The subheader inside "Control tower" reads *"Compare facilitys, sort by KPIs, open Cosmos or drill into a facility."* (grammar is intentional — pack terms are pluralised with a trailing "s" without localisation).

### Step 2 — Verify the API reflects the switch

Get your project ID first (from the URL or the dropdown's `value`), then:

```bash
TOKEN="your-jwt"
PROJECT_ID="your-project-uuid"

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/projects/$PROJECT_ID/industry-pack" \
  | jq '.pack | {pack_id, label, terminology, kpi_labels}'
```

**Expected:**
```json
{
  "pack_id": "healthcare",
  "label": "Healthcare & Labs",
  "terminology": { "site": "Facility", "asset": "Equipment", "line": "Ward", "batch_unit": "Session" },
  "kpi_labels": { "health": "Equipment health", "anomalies": "Deviations", "readings": "Monitor data" }
}
```

### Step 3 — Switch to Logistics, then Energy, then back to Manufacturing

> 🖱️ **Action:** Change the dropdown to "Logistics & Warehousing".
> ✅ **Expected:** Hint line becomes `Warehouse · System · Zone`; Site column header becomes **Warehouse**; KPIs become **Reliability** / **Exceptions**.

> 🖱️ **Action:** Change the dropdown to "Energy & Utilities".
> ✅ **Expected:** Hint line becomes `Station · Unit · Feeder`; Site column header becomes **Station**; KPIs become **Asset health** / **Events**.

> 🖱️ **Action:** Change the dropdown back to "Manufacturing".
> ✅ **Expected:** Hint line returns to `Plant · Machine · Line`; Site column header is **Plant**; KPIs return to **Asset health** / **Process faults**.
> ✅ **Expected:** Every switch round-trips; row counts, site IDs, and health scores in the control tower are unchanged — only labels change.

### Step 4 — Confirm persistence across refresh

> 🖱️ **Action:** Leave the dropdown on "Manufacturing" (or any pack you want), press **Ctrl+Shift+R** to hard-refresh.
> ✅ **Expected:** Dropdown re-hydrates to the last-selected pack (read from `sense_projects.config.physiq_pack.pack_id`).

### Step 5 — Patch via API (scriptable path)

For automation, skip the UI and PATCH directly:

```bash
curl -s -X PATCH "http://localhost:4001/v1/physiq/projects/$PROJECT_ID/industry-pack" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"pack_id":"healthcare"}' \
  | jq '.pack.terminology'
# {"site":"Facility","asset":"Equipment","line":"Ward","batch_unit":"Session"}
```

### What this validates

| Check | Where it lives |
|------|----------------|
| 5 presets return consistent shapes | `GET /v1/physiq/industry-packs` |
| Per-project pack read | `GET /v1/physiq/projects/:id/industry-pack` |
| Per-project pack switch | `PATCH /v1/physiq/projects/:id/industry-pack` (merges into `sense_projects.config.physiq_pack`) |
| UI hint line reflects terminology | `apps/web/src/app/(app)/physiq/page.tsx` → `{siteLabel} · {pack.terminology.asset} · {pack.terminology.line}` |
| Control tower column headers re-render | Same file — `healthKpi`, `anomaliesKpi`, `siteLabel` are read from `pack` |
| No data mutation on switch | `mergePhysiqPack()` only touches `config.physiq_pack`; sites, assets, readings unaffected |

---

## Scenario 30: Full E2E Demo — Seed to Agent to Workflow

**Phase:** E2E Demo
**Status:** ✅ Implemented
**Time:** ~20 min
**Purpose:** Complete walkthrough of every PhysIQ capability in one flow

### Flow Summary

```
1.  Verify framework readiness
2.  Ensure Sense project exists
3.  Seed Scenario 1 (Factory co-pilot)
4.  Verify control tower shows factory
5.  Open site → verify 5 assets across 2 lines
6.  Open Filler-01 → verify tags, sparklines, anomalies, dual health
7.  Run anomaly detection → verify new anomalies
8.  Ask agent: "How many open anomalies?" (site-scoped)
9.  Ask agent: "Show top risky assets"
10. Ask agent: "What is average health?"
11. Install workflow template
12. Seed Logistics demo → verify multi-industry
13. Seed Buildings demo → verify 3 industries
14. Compare 3 sites side-by-side
15. Check Cosmos planets → verify 3 industries
16. Run pnpm physiq:accuracy → all pass
```

### Step-by-Step

**Step 1 — Framework check**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/framework" | jq '.schema.ready'
# Expected: true
```

**Step 2 — Ensure project exists**
> Navigate to `/sense` → create project if needed

**Step 3 — Seed factory**
> `/physiq` → Click **Scenario 1: Factory co-pilot**

**Step 4 — Verify control tower**
> ✅ "Gruve Keka Plant" visible with health score and anomaly count

**Step 5 — Open site**
> Click "Gruve Keka Plant" → 5 assets, 2 lines, stats populated

**Step 6 — Open Filler-01**
> Click "Filler-01" → tags with values, sparkline charts, anomalies, dual health models

**Step 7 — Run detection**
> Click "Run anomaly detection" → anomalies list updates

**Step 8-10 — Agent questions**
> Back to `/physiq` → Scope to "Gruve Keka Plant"
> Ask all 3 quick questions → verify numeric answers

**Step 11 — Install workflow**
> Install "Log PhysIQ anomaly" template → note workflow ID

**Step 12-13 — Multi-industry**
> Click "Logistics demo" → "Regional DC — West" appears
> Click "Buildings demo" → "HQ Tower A" appears

**Step 14 — Compare sites**
> Check Compare boxes on 3 sites → comparison grid appears

**Step 15 — Cosmos**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/planets" \
  | jq '.planets[] | {name, sites_count}'
# Expected: Manufacturing (2+), Logistics (1), Buildings (1)
```

**Step 16 — Regression**
```bash
pnpm physiq:accuracy
# Expected: 5/5 PASS
```

> ✅ **Final expected state:**
> - 3+ sites across 3 industries
> - 7+ assets with tags, readings, anomalies, and health scores
> - Agent answers all 5 question patterns correctly
> - Workflow template installed
> - Cosmos planets reflect all 3 industries

---

## Scenario 31: Sense → PhysIQ — Readiness, Bridge, and Sync (real data)

**Phase:** Data bridge (roadmap Phase 1 + 2)  
**Status:** ✅ Implemented  
**Time:** ~25 min  
**Purpose:** Prove that a **Sense CSV table** can drive **PhysIQ readings** without hand-written `readings/batch` loops.  
**Spec / user guide:** [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md)

### What this validates

| Check | Where it lives |
|-------|----------------|
| Project-scoped readiness | `GET /v1/physiq/projects/:projectId/readiness` |
| Table scoring + column suggest | `readiness.ts` heuristics |
| Bridge CRUD | `GET/POST .../projects/:id/bridges`, `PATCH/DELETE .../bridges/:id` |
| Idempotent incremental sync | `POST .../bridges/:id/sync` + `sense-bridge.ts` |
| UI wiring | `ReadinessPanel.tsx` on `/physiq` when a Sense project is selected |
| Regression guard | `pnpm physiq:accuracy` → **5/5 PASS** after bridge work |

### Prerequisites

1. API + Web running (`apps/api`, `apps/web`).  
2. Fresh **Sense project** (or dedicated test project).  
3. CSV with **timestamp + numeric** columns and optional **device/asset id** column (e.g. `device_id`, `recorded_at`, `temperature_c` — see [15-REAL-EXAMPLE-IMPLEMENTATION.md](./15-REAL-EXAMPLE-IMPLEMENTATION.md)).

### Step-by-step (UI path)

1. 🖥️ **`/sense`** — Create or open the project → **Add connector** → **CSV upload** → upload the sensor CSV.  
   ✅ **Expected:** A `sense_tables` row appears; records visible in Sense.

2. 🖥️ **`/physiq`** — Select the **same** Sense project in the dropdown.  
   ✅ **Expected:** **Sense → PhysIQ Setup** card renders with a **6-step readiness** checklist and **candidate tables** with scores.

3. 🔍 **API verify (optional):**
   ```bash
   curl -s -H "Authorization: Bearer $TOKEN" \
     "http://localhost:4001/v1/physiq/projects/$PROJECT_ID/readiness" | jq '.tables[0].candidate_mapping, .steps'
   ```
   ✅ **Expected:** `candidate_mapping` includes plausible `asset_id_col`, `ts_col`, `value_col`; steps show `sense_project_exists` + `has_tables_with_timeseries_shape` as **done** when data qualifies.

4. 🖱️ **Create PhysIQ site + assets** (existing flow — API or UI) so **`external_id`** on each asset matches the CSV’s device column values (e.g. `freezer-01`, `freezer-02`).

5. 🖱️ In **Sense → PhysIQ Setup**, click **+ New bridge**.  
   ✅ **Expected:** Form **pre-filled** from readiness suggestion where possible. Submit with correct `sense_table_id`, `site_id`, and mapping (`ts_format` if not ISO).

6. 🖱️ Click **Sync now** on the bridge row.  
   ✅ **Expected:** First sync — `readings_written` equals row count (e.g. 41). Second sync — **0** new writes (idempotent ✅).

7. 🖥️ Open an asset on `/physiq/assets/[id]` — confirm **sparklines** and reading count.  
   🖱️ **Run anomaly detection** / **score health** as in Scenarios 11–12.

8. 🖱️ **Regression:** from repo root:
   ```bash
   pnpm physiq:accuracy
   ```
   ✅ **Expected:** **5/5 PASS**.

### Failure hints

| Symptom | Likely cause |
|---------|----------------|
| `readings_written: 0` | Asset `external_id` ≠ CSV device column values |
| `rows_skipped_invalid` high | Wrong `ts_format` (ISO vs epoch) |
| Readiness shows 0 tables | CSV uploaded under a **different** Sense project than selected on `/physiq` |

---

## Scenario 32: Phase 3 — Setup wizard (UI)

**Phase:** Onboarding (roadmap Phase 3 MVP)  
**Status:** ✅ Implemented  
**Time:** ~10 min (explore) + overlap with Scenario 31 for real data  
**Purpose:** Validate **guided steps**, **`setup-state` API**, and **persistence** (`physiq_setup` in `sense_projects.config`).

### What this validates

| Check | Where it lives |
|-------|----------------|
| Derived wizard steps | `GET /v1/physiq/projects/:projectId/setup-state` |
| Manual step + completed flags | `PATCH /v1/physiq/projects/:projectId/setup-state` |
| UI route | `/physiq/setup/[projectId]` |
| Entry CTA | **Setup wizard** button next to Sense project on `/physiq` |
| Bridge work inside wizard | Reuses `ReadinessPanel` on mapping / sync / done steps |

### How to test from the UI

1. **Prerequisites:** API + web running; logged in; at least one Sense project (create in `/sense` if needed).

2. 🖥️ Open **`/physiq`**.

3. 🖱️ In the **Sense project** row, click **Setup wizard** (or browse to **`/physiq/setup/<your-project-id>`** manually).

4. ✅ **Expected:** Seven step tiles appear (**Confirm industry pack** → **Control tower**). One tile is highlighted as **current**; green checkmarks show completed steps based on real readiness (sites, bridges, readings).

5. 🖱️ Click **step 1 — industry**: change the **industry pack** dropdown if shown; verify no errors.

6. 🖱️ Click **step 2 — Sense data**: follow link to **`/sense`** if you still need to upload CSV (optional if you already have Scenario 31 data).

7. 🖱️ Click **steps 3–6** in any order (or use **Jump to recommended** when the banner appears): the **Sense → PhysIQ Setup** panel should appear for bridge/sync steps — complete **Scenario 31** actions here (bridge + **Sync now**).

8. 🖱️ After readings exist, **done** step should show **Open control tower** and optional **Mark wizard finished**.

9. 🔍 **API verify:**
   ```bash
   curl -s -H "Authorization: Bearer $TOKEN" \
     "http://localhost:4001/v1/physiq/projects/$PROJECT_ID/setup-state" | jq '.current_step, .recommended_step, .steps'
   ```

10. 🖱️ **Persistence:** Click another step, refresh the browser — if you used **manual** navigation, selection is restored from `physiq_setup.manual_step` until you click **Jump to recommended** (`clear_manual_step`).

11. **Regression:** `pnpm physiq:accuracy` → **5/5 PASS**.

### Failure hints

| Symptom | Likely cause |
|---------|----------------|
| 404 on setup route | Wrong `projectId` UUID or not your project |
| All steps green but no data | Demo-only project — run Scenario 31 or seeders |
| Step tiles don’t update after sync | Refresh the page or switch step (readiness is recomputed on load) |

---

## Scenario 33: Phase 4/5A/5B — Auto-layout + pro 3D viewer + diagram apply

**Phase:** 3D layout (roadmap Phase 4 MVP)  
**Status:** ✅ Implemented  
**Time:** ~8 min  
**Purpose:** Validate persisted coordinates, layout API, site-page tables, upgraded 3D site viewer controls/labels/blink, Vision diagram→layout apply, Cosmos 3D preview, and grid math tests.

### What this validates

| Check | Where it lives |
|-------|----------------|
| Autolayout API | `POST /v1/physiq/sites/:siteId/autolayout` |
| Persisted coordinates | `sense_lines.position_json`, `sense_assets.position_json` |
| Layout API | `GET /v1/physiq/cosmos/sites/:siteId/layout` |
| Site UI | `/physiq/sites/:siteId` — **Run auto-layout**, **3D layout (Phase 4)** tables, **Refresh layout**, **Full plant 3D diagram** |
| Diagram apply UI | `/physiq/sites/:siteId` — **Phase 5 — Apply from Vision diagram** |
| Cosmos 3D preview | `/cosmos?planet=physiq&site=<uuid>` — bottom-right **PhysIQ · Site layout (3D)** |
| Pure layout math | `pnpm physiq:layout-test` → `computeGridV1Layout` vitest |

### How to test from UI

1. Open `/physiq`, then open a site detail page (`/physiq/sites/:siteId`).
2. Click **Run auto-layout**.
3. ✅ Confirm the message includes **line(s)** and **asset(s)** counts (e.g. `0 line(s), 1 asset(s)`) and that the **3D layout (Phase 4)** section shows **Lines** / **Assets** tables with **x, y, z** matching your data (not empty after a successful run).
4. In **Full plant 3D diagram** (same card), confirm:
   - lanes and assets are visually separated (not stacked into one block)
   - labels are visible without hover
   - critical assets (`health < 40`) blink red
   - clicking a block pins the info card; clicking empty area clears selection
5. Toggle bottom-left controls inside the canvas:
   - **View: Isometric/Top**
   - **Labels: On/Off**
   - **Critical blink: On/Off**
   Confirm each toggle changes behavior immediately.
6. Click **Refresh layout** on that card; values should stay stable unless you changed site topology.
7. In **Phase 5 — Apply from Vision diagram**, choose a diagram with `ocr_status = completed`, click **Create review draft**, then **Apply approved** (or use **Scenario 35** for **Validate vs system** → **Generate 3D (validated)**), and confirm:
   - success message shows draft/total assets and confidence (draft path) or applied counts (apply path)
   - extraction history gets a new row (`pending`/`reviewed` after draft; `applied` after apply or validated 3D build)
   - coordinates and 3D diagram update after apply / validated build.
8. Click **Open in Cosmos** (same as `/cosmos?planet=physiq&site=<site-uuid>`).
9. ✅ In the **bottom-right** panel, confirm **PhysIQ · Site layout (3D)** loads, shows the site name, and renders **orange grid + meshes** (lines as dark slabs if any; assets as coloured boxes by health). Orbit drag and scroll zoom should work inside the panel.
10. Compare a sample asset’s **x, y, z** in the site tables with the approximate arrangement in the mini scene (same source: `…/layout`).
11. Run **Run auto-layout** again from the site page; reopen Cosmos — no errors; coordinates remain deterministic.

### Optional API verify

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/sites/$SITE_ID/autolayout"

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/physiq/cosmos/sites/$SITE_ID/layout" | jq '.lines[0].position, .assets[0].position'

curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"diagram_id":"<vision-diagram-id>","apply":true}' \
  "http://localhost:4001/v1/physiq/sites/$SITE_ID/layout/from-diagram"
```

### Failure hints

| Symptom | Likely cause |
|---------|----------------|
| 404 on autolayout | Site not owned by current user or wrong site ID |
| Site tables empty / wrong | Not signed in, or layout `GET` failed — check Network tab for `/v1/physiq/cosmos/sites/.../layout` |
| 3D still clumped | Hard refresh and rerun autolayout; viewer uses display spacing transform while preserving table coordinates |
| Labels too busy for big site | Toggle **Labels: Off** in canvas controls |
| Diagram apply fails | Check selected diagram exists for your user and `ocr_status=completed` |
| Cosmos panel shows `HTTP 401` | Missing or expired token — sign in again |
| Mini 3D empty but tables have rows | Rare fetch race — refresh Cosmos; confirm `layout` JSON has `assets` |
| Main starfield unchanged | Expected — full planet scene is separate from the **site layout preview** panel |

---

## Scenario 34: Phases 4–8 — Tree autolayout, SSE site stream, per-tag rules, utilisation & OEE (UI)

**Phase:** Roadmap `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md` — Phases **4 (completion)**, **6**, **7**, **8** (Phase **5** full Vision bbox extraction remains optional; **5A/5B** unchanged).  
**Status:** ✅ Implemented (engineering MVP)  
**Time:** ~12 min  
**Purpose:** From the browser, confirm **tree autolayout**, **live SSE** updates on the asset page, **rule-based anomalies** on a tag, and **utilisation / OEE** cards.

### Prerequisites

- API `http://localhost:4001`, Web `http://localhost:3001` running (`pnpm dev` in `apps/api` and `apps/web`).
- Signed-in user with at least one PhysIQ site with assets (e.g. run **Manufacturing demo** or **Scenario 1** from `/physiq`).

### A — Tree autolayout (API)

1. Copy a `siteId` from `/physiq` → site row or URL.
2. In a terminal (replace `TOKEN` and `SITE_ID`):

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"mode\":\"tree_v1\"}" \
  "http://localhost:4001/v1/physiq/sites/$SITE_ID/autolayout"
```

3. ✅ Response JSON includes `"mode":"tree_v1"` and non-zero `assets_updated` when the site has assets.
4. Open `/physiq/sites/<siteId>` → **Refresh layout** / tables — coordinates should differ from a previous **grid** run (x/z ring pattern).

### B — Live site stream + asset UI (no extra tools)

1. Open `/physiq/assets/<assetId>` for any asset on that site.
2. ✅ Within a few seconds you should see a green **Site stream:** line (e.g. `reading · …` or `connected` may be skipped in UI; pings arrive every ~25s).
3. Click **Run anomaly detection** (and scoring runs after it).
4. ✅ **Site stream** hint updates with `anomaly` / `health_changed` style text and the page data refreshes without manual reload (stream drives `fetchAsset` / `loadOps`).

### C — Utilisation & OEE panel

1. On the same asset page, scroll to **Utilisation & OEE**.
2. ✅ **Derived state** shows one of `running` / `idle` / `fault` / `offline`.
3. ✅ **Availability** (and **Performance** when `design_throughput` is set on the asset) show percentages; **OEE** may show a combined value when performance is available.
4. Read the footnote bullets — **Quality** is intentionally omitted until a quality signal is mapped (expected).

### D — Per-tag detection rules (API → UI)

1. Pick a `tagId` from the asset’s tag list (browser devtools Network → `GET /v1/physiq/assets/:id` → `tags[].id`).
2. Apply a cold-chain style threshold (example):

```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"detection_rules_json\":[{\"type\":\"threshold_breach\",\"max\":-10,\"min\":-40}]}" \
  "http://localhost:4001/v1/physiq/assets/$ASSET_ID/tags/$TAG_ID"
```

3. Ingest or wait for readings, then click **Run anomaly detection** again.
4. ✅ New or updated anomalies with type **`threshold_breach`** appear when values violate the rule (in addition to z-score rows when enough history exists).

### E — Custom industry pack catalog (API)

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"pack_id\":\"demo_custom_pack\",\"label\":\"Demo custom\",\"terminology\":{\"site\":\"Yard\"}}" \
  "http://localhost:4001/v1/physiq/industry-packs"
```

✅ `GET /v1/physiq/industry-packs` (in Network tab from any PhysIQ page load that calls it, or via curl) lists **`demo_custom_pack`** alongside built-ins.

### Failure hints

| Symptom | Likely cause |
|---------|----------------|
| No **Site stream** line | Token missing/expired, or asset `site_id` null — re-open asset from a valid site |
| SSE 401 in Network | Same as any authed route — refresh session |
| Utilisation always `offline` | No recent readings in DB for that asset |
| `threshold_breach` never fires | Rule JSON typo; or values within bounds |
| 409 on custom pack | `pack_id` collides with built-in name |

---

## Scenario 35: Vision floor plan — validate plan vs system, interactive overlay, gated 3D build (UI)

**Phase:** Roadmap `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md` — Phase **5** (diagram → extraction → validation → 3D).  
**Status:** ✅ Implemented  
**Time:** ~10 min (plus OCR wait; requires AI service for full path)  
**Purpose:** Upload a sample PDF, build a **review draft** from OCR, run **Validate vs system**, then **Generate 3D (validated)** only when checks pass. Optionally drag bounding boxes on the diagram and **Save review**.

### Sample file to upload

Use the committed sample (matches the **Manufacturing demo** asset name **Demo Conveyor**):

| Path | Notes |
|------|--------|
| `docs/Gruveon/PhysIQ/samples/physiq-test-floorplan.pdf` | Contains text **Demo Conveyor** and **A-1** (same `external_id` as seed asset `asset-demo`). |

See `docs/Gruveon/PhysIQ/samples/README.md` for how to **regenerate** the PDF from source (`apps/api/scripts/generate-physiq-sample-floorplan.ts`).

### Automated checks (CI / local)

```bash
cd apps/api
pnpm physiq:layout-test
```

✅ Expect all tests **PASS** (autolayout + layout-from-diagram + **layout-plan-validation** + **Phase 5 layout route tests** in `src/routes/physiq-layout-phase5.test.ts`). From monorepo root you can run the same script with `pnpm physiq:layout-test`.

### Prerequisites

- API `http://localhost:4001` and Web `http://localhost:3001` (`pnpm dev` in `apps/api` and `apps/web`).
- **AI service** `http://localhost:8001` running so Vision OCR can complete (`AI_SERVICE_URL` on the API). Without it, new uploads stay `ocr_status=pending` / `processing`.
- Signed-in user.

### A — Seed site + readings

1. Open `/physiq` and click **Manufacturing demo** (or confirm **Demo Plant** / `site-demo` already exists).
2. ✅ Site **Demo Plant** lists asset **Demo Conveyor** with recent readings (demo seed includes history).

### B — Upload diagram (Vision)

1. Open `/vision` → open an existing Vision project or **create** one (any name).
2. On the project page, **Diagrams** tab → upload `physiq-test-floorplan.pdf` (drag/drop or file picker).
3. Wait until OCR finishes (refresh list or open **OCR** tab — diagram row should show **`completed`**).
4. ✅ Diagram appears with `ocr_status=completed`.

### C — Draft extraction on the PhysIQ site

1. Open `/physiq/sites/site-demo` (use **Demo Plant** from the control tower if the URL differs in your environment).
2. Scroll to **Phase 5 — Apply from Vision diagram**.
3. In the diagram dropdown, select **`physiq-test-floorplan.pdf` (completed)**.
4. Click **Create review draft** (`POST …/layout/from-diagram` with `apply: false`).
5. ✅ Message like “Draft extraction ready …” and a new row under extractions / review section.

### D — Review table + overlay

1. Under **Review extraction**, pick the newest extraction if not auto-selected.
2. ✅ Table lists **Demo Conveyor** with a confidence value; **Use** checkbox is on for approved rows.
3. If OCR returned **bounding boxes**, the **diagram overlay** shows rectangles aligned with the image (scaled). **Click** a box → matching table row highlights. **Drag** a box → **x / z** update from bbox center.
4. Confirm OCR blocks are assigned **one time each**. Example: if the PDF has labels for `Pump 101` and `Pump 102`, the same box must not be reused for both rows.
5. Click **Save review** after edits (persists matches, including **bbox**, to the server).

### E — Validate vs system

1. Leave **Require live readings (48h)** **unchecked** first (demo already has readings; optional strict check).
2. Click **Validate vs system**.
3. ✅ Panel shows **Validation: passed** (plan label aligns with **Demo Conveyor**; asset exists on site).
4. Toggle **Require live readings (48h)** on and validate again — ✅ should still **pass** if demo readings are within 48 hours.
5. Negative check: uncheck the approved row or force a wrong label and validate again — the API should block with a readable error or failed validation state instead of silently applying positions.

### F — Gated 3D build

1. Before validating, **Generate 3D (validated)** should stay **disabled**.
2. After a **passed** validation, click **Generate 3D (validated)**.
3. ✅ No `409` error; message confirms applied positions; **Full plant 3D diagram** / coordinate table reflect updated **x / y / z** when you **Refresh layout** if needed.
4. (Optional) **Apply approved** still applies positions **without** re-running the same validation gate — use **Generate 3D (validated)** for the product path that enforces plan vs system checks on the server.

### Failure hints

| Symptom | Likely cause |
|---------|--------------|
| No diagrams in dropdown | Diagram not owned by same user as PhysIQ site project; or upload failed |
| `Diagram OCR is not completed yet` | AI service down or OCR error — check API logs and `GET …/vision/…/ocr` |
| Validation **failed** (name mismatch) | Extraction `matched_text` does not align with Sense asset names — fix approvals or edit asset names / re-run draft |
| **Generate 3D** stays disabled | Run **Validate vs system** successfully first |
| `409` on Generate 3D | Stale extraction after asset edits — **Save review**, validate again |
| Overlay has no boxes | OCR did not return `ocr_blocks` in metadata — text-only path still validates names; drag UX needs rich OCR |
| “No approved rows to validate” (toast / network error) | Every row has **Use** unchecked — check at least one row before **Validate vs system** |
| Validation failed with **no readings in the last 48h** | **Require live readings (48h)** is on but the site has no recent `sense_asset_readings` — add data or turn the checkbox off |
| Extraction list empty after draft | Wrong site tab or refresh — open the same `/physiq/sites/:siteId` and scroll to **Phase 5**; confirm **Create review draft** succeeded (no 4xx in browser devtools **Network**) |

For a concise UI walkthrough of the same flow (including error paths), see **`19-3D-LAYOUT-AUTOGENERATION.md` → “UI — error paths”**.

---

## Quick Regression Checklist

After any code change to PhysIQ, run through this checklist:

```
[ ] curl /v1/physiq/framework → schema.ready: true
[ ] /physiq loads without errors
[ ] "Scenario 1: Factory co-pilot" seeds successfully
[ ] Site detail shows correct asset count and stats
[ ] Asset detail shows tags, sparklines, anomalies, health
[ ] "Run anomaly detection" button works and refreshes data
[ ] Health scores show for both heuristic_v1 and feature_aggregate_v1
[ ] Agent: "How many open anomalies?" returns correct number
[ ] Agent: "Show top risky assets" lists assets by health
[ ] Agent: "What is average health?" returns a number
[ ] Site compare (2-4 sites) shows side-by-side grid
[ ] Industry pack switch changes terminology without data loss
[ ] pnpm physiq:accuracy → 5/5 PASS
[ ] pnpm physiq:edge-smoke → all validations pass
[ ] pnpm physiq:layout-test → all tests PASS (autolayout + diagram heuristics + layout-plan-validation + `physiq-layout-phase5.test.ts` HTTP routes)
[ ] Scenario 31 (optional): readiness + bridge + sync on a test CSV → second sync idempotent
[ ] Scenario 32 (optional): `/physiq/setup/:projectId` — steps + setup-state + Mark wizard finished
[ ] Scenario 33 (optional): site layout tables + Run auto-layout + Cosmos `?site=` 3D preview panel
[ ] Scenario 34 (optional): asset page stream hint + Utilisation & OEE + tree autolayout POST + tag rules PATCH
[ ] Scenario 35 (optional): sample PDF → Vision OCR → site draft → validate vs system → Generate 3D (validated) + overlay
[ ] No unhandled 500 errors in API logs
```

---

## Known Limitations (Not Bugs)

| Limitation | Notes |
|------------|-------|
| Feature aggregate returns null | Needs ≥20 readings per tag — by design (insufficient data for statistical model) |
| Anomaly detection | Default z-score; optional **per-tag** `detection_rules_json` (threshold, no_data, rate_of_change) — not a full visual rule builder |
| Agent answers 5 question patterns only | Designed to be deterministic (no hallucinations); LLM path via Orbit is optional |
| Cosmos starfield vs site layout | Default planets are illustrative; **site layout** uses `…/layout` in the PhysIQ deep-link preview + site detail tables |
| Cosmos main scene | Still REST/polling; **per-site SSE** exists at `GET /v1/physiq/sites/:siteId/stream` for PhysIQ asset page — not yet wired into every control-tower widget |
| Bridge sync is on-demand only | No BullMQ scheduler yet — user clicks **Sync now** or calls API |
| Workflow templates are stubs | Log nodes only — extend with Slack/email/CMMS nodes in Orbit |
| Tag metadata is JSON (not schema-enforced) | Flexible by design for multi-protocol environments |
| Health scoring is not per-asset-class calibrated | Same thresholds for all asset types; future: per-class tuning |

---

## Document Map

| Doc | Role |
|-----|------|
| `../Vision-PhysIQ-UI-TEST-GUIDE.md` | **Vision + PhysIQ** — consolidated manual UI checklist (entry point before deep scenarios below) |
| `06-SCENARIOS.md` | Marketing / demo narratives (9 industry stories) |
| `13-SCENARIO-IMPLEMENTATION-GUIDE.md` | API table, architecture, testing reference |
| `07-TESTING-AND-ACCURACY.md` | Accuracy strategy, CI expectations |
| `09-PROGRESS-TRACKER.md` | Phase completion vs roadmap |
| `14-TESTING-SCENARIOS.md` (this file) | **E2E testing** — step-by-step, curl + UI (incl. Scenario 31 bridge) |
| `16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md` | Phased vision; Phases 1–2 ✅ |
| `17-SENSE-PHYSIQ-BRIDGE-DESIGN.md` | Phase 1+2 as-built; API + UI usage |
| `05-INDUSTRY-PACKS.md` | Industry pack positioning and terminology |
| `08-COSMOS-INTEGRATION.md` | 3D Cosmos vision and API sketch |
| `11-CONNECTOR-METADATA.md` | Tag metadata contract for edge/MQTT/OPC-UA |
| `12-EDGE-RUNTIME-REFERENCE.md` | Edge gateway pattern reference |
