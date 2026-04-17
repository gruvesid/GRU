## Gruveon PhysIQ — Scenario implementation guide (Physical AI & Predictive AI)

This document complements `06-SCENARIOS.md` (narrative demos) with **step‑by‑step** guidance: how the app works, how to implement scenarios via **backend** and **UI**, and how to **test**. Use it for enablement, pilot runbooks, and QA.

**Master test checklist (Sense/Pulse format):** `14-TESTING-SCENARIOS.md` — platform + narrative status tables, UI path reference, smoke script, **Scenario 31** (Sense bridge E2E).

**Sense → PhysIQ bridge (Phase 1+2):** [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md) · roadmap [16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md](./16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md).

---

### 1. How the application works (end‑to‑end)

**1.1 Startup and data foundation**

1. The API starts and runs `initDb`, Sense schema helpers, then **`initPhysiqSchema`** (see `apps/api/src/routes/physiq.ts`), which creates PhysIQ tables: `sense_sites`, `sense_lines`, `sense_assets`, `sense_asset_tags`, `sense_asset_readings`, `sense_asset_predictions`, `sense_asset_anomalies`, `physiq_timeline_entries`, etc.
2. PhysIQ **sites** belong to a **Sense project** (`sense_projects`). You need at least one project and user context (normal app login) before creating or seeding sites.

**1.2 Physical AI (in product terms)**

“Physical AI” here means: **grounding intelligence in real‑world entities and sensor streams**—sites, lines, assets, tags, time‑series readings, optional **metadata** on tags and readings (`physiq_meta`, `raw_json` with `origin`, `modality`, `blob_uri` per `11-CONNECTOR-METADATA.md`). Ingestion paths include batch APIs and **MQTT / OPC‑UA** bridge routes.

**1.3 Predictive AI (in product terms)**

“Predictive AI” here means: **health scoring**, **anomaly detection**, and **stored predictions**—notably `heuristic_v1` and `feature_aggregate_v1` in `health-scoring.ts`, with rows in `sense_asset_predictions` and anomalies in `sense_asset_anomalies`. The **PhysIQ Agent** answers some questions **deterministically** from the database (`tryAnswerPhysiqDeterministic` in `chat-aggregate.ts`) before optional Orbit/LLM paths.

**1.4 Closed‑loop actions**

When anomalies or health degradation occur, the platform can emit events (`physiq.asset.anomaly_detected`, `physiq.asset.health_degraded`) and **Gruveon workflows** can run from site metadata; **timeline** entries link activity on asset pages (`orbit-hooks.ts`).

**1.5 Typical flow (numbered)**

1. Log in to the web app; ensure a Sense **project** exists.
2. Seed or create **sites → assets → tags**.
3. Ingest **readings** (batch or bridge).
4. Run **detect anomalies** and **score health** on an asset (API or UI).
5. Use **PhysIQ Agent** for metrics questions; configure **Orbit** agent/embed for richer answers.
6. Optional: install **workflow templates**, open **Cosmos** for immersive map view.

---

### 2. API surface (base path)

All routes below are under **`/v1`** and require **authenticated** requests (same session as other Gruveon API usage), e.g. `Authorization: Bearer <token>` from your app.

| Area | Method | Path | Purpose |
|------|--------|------|---------|
| Readiness | GET | `/physiq/health` | Sites count, `schema_ready`, `framework_version` |
| Readiness | GET | `/physiq/framework` | Full schema/capability status |
| Packs | GET | `/physiq/industry-packs` | Preset industry packs |
| Packs | GET/PATCH | `/physiq/projects/:projectId/industry-pack` | Read/update merged pack |
| Workflows | GET | `/physiq/workflow-templates` | List templates |
| Workflows | POST | `/physiq/workflow-templates/:templateId/install` | Install template to a site |
| Cosmos | GET | `/physiq/cosmos/industries` | Industry list |
| Cosmos | GET | `/physiq/cosmos/planets` | Planets |
| Cosmos | GET | `/physiq/cosmos/planets/:planetId/sites` | Sites on a planet |
| Cosmos | GET | `/physiq/cosmos/sites/:siteId/layout` | Layout |
| Cosmos | GET | `/physiq/cosmos/sites/:siteId/state` | Live state |
| Sites | GET | `/physiq/sites` | List sites (optional `?industry=` ) |
| Sites | GET | `/physiq/sites/:siteId` | Site detail |
| Sites | POST | `/physiq/sites/batch` | Upsert sites |
| Agents | GET | `/physiq/orbit-agents` | Orbit agents for picker |
| Agent cfg | GET/PATCH | `/physiq/sites/:siteId/agent-settings` | Site agent settings |
| Agent cfg | POST | `/physiq/sites/:siteId/generate-agent-key` | API key |
| Agent cfg | POST | `/physiq/sites/:siteId/enable-ask-agent` | Enable ask agent |
| Assets | POST | `/physiq/assets/batch` | Upsert assets |
| Assets | GET | `/physiq/assets/:assetId` | Asset detail (+ `physiq_meta`, predictions summary) |
| Readings | POST | `/physiq/readings/batch` | Ingest readings |
| Tags | PATCH | `/physiq/assets/:assetId/tags/:tagId` | Tag metadata |
| Readings | GET | `/physiq/assets/:assetId/readings` | Time series |
| Timeline | GET | `/physiq/assets/:assetId/timeline` | Timeline |
| Predictive | POST | `/physiq/assets/:assetId/detect-anomalies` | Run detection |
| Predictive | POST | `/physiq/assets/:assetId/score-health` | Compute health |
| Agent | POST | `/physiq/agent/chat` | PhysIQ agent (body: `question`, optional `site_id`) |
| Demos | POST | `/physiq/demo/seed-anomaly` | Seed manufacturing-style anomaly demo |
| Demos | POST | `/physiq/demo/seed-scenario-1-factory` | **Scenario 1** — Factory AI co-pilot (Gruve Keka Plant, two lines) |
| Demos | POST | `/physiq/demo/seed-logistics` | Logistics demo tenant |
| Demos | POST | `/physiq/demo/seed-buildings` | Buildings demo tenant |
| Readiness | GET | `/physiq/projects/:projectId/readiness` | Project checklist + table candidates + mapping suggest |
| Sense bridge | GET | `/physiq/projects/:projectId/bridges` | List bridges |
| Sense bridge | POST | `/physiq/projects/:projectId/bridges` | Create bridge (Sense table → PhysIQ readings) |
| Sense bridge | PATCH | `/physiq/bridges/:bridgeId` | Update mapping / status |
| Sense bridge | DELETE | `/physiq/bridges/:bridgeId` | Remove bridge (readings retained) |
| Sense bridge | POST | `/physiq/bridges/:bridgeId/sync` | On-demand sync from `sense_records` |
| Wizard | GET | `/physiq/projects/:projectId/setup-state` | Phase 3 — derived wizard steps + hints |
| Wizard | PATCH | `/physiq/projects/:projectId/setup-state` | Persist `manual_step`, `completed_at`, `clear_manual_step` |
| Bridges | POST | `/physiq/bridge/mqtt` | MQTT‑shaped batch |
| Bridges | POST | `/physiq/bridge/opcua` | OPC‑UA‑shaped batch |

---

### 3. Scenario catalog — Physical AI & Predictive AI

Each scenario maps to **narrative** detail in `06-SCENARIOS.md`. Below: **what to do in product** and **how to validate**.

| # | Scenario name | Physical AI focus | Predictive AI focus | Primary backend | Primary UI |
|---|----------------|-------------------|---------------------|-----------------|------------|
| 1 | Factory co‑pilot | OT tags, asset model | Health, anomalies, agent answers | **`POST .../demo/seed-scenario-1-factory`**, agent chat | **Scenario 1: Factory co-pilot** button → site → asset → agent |
| 2 | Quality / process drift | Multi‑tag readings | Anomaly windows, explanations | readings batch, detect, agent | Asset detail, sparklines |
| 3 | Smart warehouse | Conveyors, motors | Risk ranking, 7‑day style questions | seed‑logistics, agent chat | PhysIQ home, Logistics demo button |
| 4 | Smart buildings | HVAC/energy tags | Usage vs expected | seed‑buildings, agent | Buildings demo, Cosmos |
| 5 | Healthcare / lab uptime | Cold chain, thresholds | Excursion detection | readings + detect | Asset anomalies list |
| 6 | Robotics / test cell | Normalized streams, gateways | Edge‑origin anomalies | bridge routes, metadata | Agent + Cosmos |
| 7 | Edge GPU + MCU two‑tier | `edge_tier` metadata | Cloud rescore merge | `raw_json.origin`, detect | Compare anomalies + details |
| 8 | Vision / inspection‑lite | Derived OK/NG tags | Correlate with process tags | readings + tags metadata | Charts + agent |
| 9 | Mobile medical triage parity | Dual path ingest | Edge vs cloud disagreement | origin + rescoring rules | Audit-style review |
| 10 | Lighthouse / executive | Industry map | Site health at a glance | cosmos endpoints | `/cosmos?planet=physiq` |

---

### 4. Backend: how to implement a scenario

**4.1 Prerequisites**

- API running; user authenticated.
- `GET /v1/physiq/framework` returns `schema.ready: true` (tables created).

**4.2 Option A — Demo seeds (fastest)**

1. `POST /v1/physiq/demo/seed-anomaly` — manufacturing-style anomaly/heuristic path.
2. `POST /v1/physiq/demo/seed-scenario-1-factory` — **Scenario 1** narrative: site **Gruve Keka Plant**, two **lines** (Line 1 stressed vs Line 2 healthy), five assets, dual tags per asset, manufacturing **industry pack**, anomaly detection + health scoring run server-side. Idempotent for fixed ids (`site-scenario1-factory`, lines `line-s1-l1` / `line-s1-l2`).
3. `POST /v1/physiq/demo/seed-logistics` — logistics pack + sample data.
4. `POST /v1/physiq/demo/seed-buildings` — buildings pack + sample data.

Use **project picker** payloads as required by your environment (the UI sends the same calls with the logged-in user’s project).

**4.3 Option B — Explicit modeling**

1. `POST /v1/physiq/sites/batch` — create/update sites (include `project_id`, `industry`).
2. `POST /v1/physiq/assets/batch` — assets under a site.
3. `POST /v1/physiq/readings/batch` — time‑series (optionally `tag_metadata` / `raw_json` for edge or multimodal‑lite).
4. `POST /v1/physiq/assets/:assetId/detect-anomalies` — populate anomalies.
5. `POST /v1/physiq/assets/:assetId/score-health` — write predictions and emit downstream hooks.

**4.4 Industry pack**

- `PATCH /v1/physiq/projects/:projectId/industry-pack` with merged pack JSON (terminology, KPI labels, A‑model stages) so UI and agent language match the scenario.

**4.5 Workflows**

- `GET /v1/physiq/workflow-templates` → `POST /v1/physiq/workflow-templates/:templateId/install` with `site_id` to attach Gruveon workflows; set site metadata keys as returned for triggers.

**4.6 Example (curl shape — replace token and IDs)**

```http
POST /v1/physiq/agent/chat
Content-Type: application/json
Authorization: Bearer <access_token>

{
  "question": "How many open anomalies?",
  "site_id": "<optional-site-uuid>"
}
```

---

### 5. UI: step‑by‑step guidance

**5.1 Control tower (`/physiq`)**

1. Open **PhysIQ** from the app navigation.
2. Use **industry** / **project** filters if present.
3. Use **Manufacturing demo**, **Scenario 1: Factory co-pilot**, **Logistics**, or **Buildings** actions to seed data when needed (Scenario 1 matches `06-SCENARIOS.md` Story 1).
4. Select a **site** for the agent dropdown (optional) and try **quick questions** or free text.
5. Open **workflow templates** section: install a template, copy **metadata key** hints to site settings for triggers.

**5.2 Site and asset**

1. From the sites table, open a **site** (URL pattern includes site id).
2. Open an **asset** to see tags, **sparklines**, **anomalies**, **health** models, **timeline**.
3. Use **Run anomaly detection** / **Score health** actions if exposed on the asset page.

**5.3 Cosmos**

1. Navigate to **Cosmos** (e.g. `/cosmos?planet=physiq` or site‑deep link as implemented).
2. Use the **industry map / lighthouse** strip to jump back to PhysIQ sites.

**5.4 Connectors page**

- For connector documentation and metadata contracts, see `11-CONNECTOR-METADATA.md` and the Connectors area of the app for integration setup that feeds PhysIQ.

---

### 6. Testing

**6.1 Automated (CI / local)**

- From repo root: `pnpm physiq:accuracy` — deterministic agent checks and schema bootstrap (see `apps/api/scripts/physiq-accuracy.ts`).
- `pnpm physiq:edge-smoke` — MQTT bridge defaults and edge‑origin path (see `12-EDGE-RUNTIME-REFERENCE.md`).
- CI: `.github/workflows/deploy.yml` runs these scripts when configured.

**6.2 Manual regression checklist (per release)**

1. `GET /v1/physiq/health` — `ok` true after migrations.
2. Seed one demo; confirm sites appear on `/physiq`.
3. Open an asset; confirm readings chart loads.
4. Run detect + score; confirm anomalies and health update.
5. Agent: ask “How many open anomalies?” — answer matches DB counts.
6. Optional: install workflow template; confirm no API error.

**6.3 Predictive quality (pilot)**

- Follow `07-TESTING-AND-ACCURACY.md` for ground‑truth questions, model validation, and edge reconciliation metrics.

**6.4 Scenario 1 — Factory AI co-pilot (end‑to‑end test)**

Prerequisites: a **Sense project** exists for the logged-in user; API and web are running.

1. **Seed (UI)** — On `/physiq`, click **Scenario 1: Factory co-pilot**. Wait for the table to refresh.  
   **Or (API)** — `POST /v1/physiq/demo/seed-scenario-1-factory` with a valid session token. Expect `200` and JSON including `site_id` (`site-scenario1-factory`), `lines` (two rows with `avg_health_score` and per-asset health), `site_avg_health`, `total_open_anomalies`, `critical_assets`, `suggested_agent_questions`.
2. **Verify project pack** — `GET /v1/physiq/projects/:projectId/industry-pack` should show `pack_id: manufacturing` after seed (UI refreshes pack when a project is selected).
3. **Sites list** — `GET /v1/physiq/sites` should include **Gruve Keka Plant** with `health_score` (aggregate of latest predictions), `open_anomalies`, `critical_assets` (Line 1 assets use `criticality: critical`).
4. **Site detail** — `GET /v1/physiq/sites/site-scenario1-factory` should list five assets with `line_id` pointing at Line 1 (Filler‑01, Conveyor‑03, Packer‑02) vs Line 2 (Press‑01, Welder‑01); Line 1 assets should show **lower** `health_score` than Line 2 on average.
5. **Asset drill‑down** — Open an asset from the UI (e.g. **Filler‑01**); confirm tags **Temperature** / **Vibration**, sparklines, anomalies, and health scores.
6. **Agent (scoped)** — Set agent site to **Gruve Keka Plant** and ask: `How many open anomalies?`, `Show top risky assets`, `What is average health?`, or `Why is Line 1 at risk this week?` (`POST /v1/physiq/agent/chat` with `site_id` = `site-scenario1-factory`). Deterministic answers should align with seeded data.
7. **Regression** — Run `pnpm physiq:accuracy` from repo root to ensure deterministic PhysIQ agent paths still pass after changes.
8. **Optional** — Install a workflow template for this site and attach site metadata keys so anomaly/health events can trigger Gruveon workflows (`workflow-templates` + site `metadata_json`).

---

### 7. Mapping “Physical AI” and “Predictive AI” to documentation

| Theme | Doc |
|-------|-----|
| Narrative scenarios | `06-SCENARIOS.md` |
| Readiness layers | `06-SCENARIOS.md` (intro) |
| Progress / phases | `09-PROGRESS-TRACKER.md` |
| Testing strategy | `07-TESTING-AND-ACCURACY.md` |
| Connectors & metadata | `11-CONNECTOR-METADATA.md` |
| Edge runtime story | `12-EDGE-RUNTIME-REFERENCE.md` |
| Research patterns | `10-REFERENCE-RESEARCH-AND-PATTERNS.md` |

---

### 8. Scenario 1 — what the backend creates (reference)

Implementation lives in `apps/api/src/routes/physiq.ts` (`seedFactoryCopilotScenarioForUser`).

| Item | Value |
|------|--------|
| Site id | `site-scenario1-factory` |
| Site name | Gruve Keka Plant |
| Industry | `manufacturing` |
| Lines | `line-s1-l1` — Line 1 — Filling & packaging; `line-s1-l2` — Line 2 — Assembly |
| Line 1 assets (critical) | Filler-01, Conveyor-03, Packer-02 — temperature + vibration spikes for z‑score anomalies |
| Line 2 assets (medium) | Press-01, Welder-01 — stable series, higher health |
| Pack | `manufacturing` merged into `sense_projects.config.physiq_pack` |

Re-running the seed **clears and replaces** this site’s PhysIQ rows (same fixed ids).

---

### 9. Summary

- **Physical AI** in PhysIQ is implemented through **sites, assets, tags, readings, bridges**, and **metadata** that ties the digital twin to real equipment.
- **Predictive AI** is implemented through **anomaly detection**, **dual health models**, **stored predictions**, and the **PhysIQ Agent** (deterministic + Orbit/LLM).
- **Scenarios** combine both: use **seeds** or **batch APIs**, then **UI** walkthroughs and **automated + manual** tests to validate demos and pilots.

For questions that require **free‑form** reasoning, ensure **Orbit** and LLM configuration are available in your environment; for **auditable numbers**, rely on deterministic questions and the accuracy harness.
