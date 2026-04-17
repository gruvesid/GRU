## Gruveon PhysIQ — Progress Tracker

Lightweight, living document to track where we are and what’s next.

### Legend

- 🔴 Not started
- 🟡 In progress
- 🟢 Done

---

### Research pause — External patterns (ROS / IKA / embedded ML)

**Purpose:** Align PhysIQ with **robust, flexible** real‑world patterns (robotics stacks, A‑model pedagogy, edge tiers, embedded triage) without scope creep into shipping ROS itself.

- 🟢 Capture reference architectures and **gap analysis** in `10-REFERENCE-RESEARCH-AND-PATTERNS.md`.
- 🟢 Update PRD, design, technical architecture, industry packs, scenarios, testing, and implementation phases.
- 🟢 Add demo narratives for **robotics‑adjacent**, **two‑tier edge**, **vision‑lite**, and **medical dual‑path** scenarios (`06-SCENARIOS.md`).

**Exit criteria:** Stakeholders can trace PhysIQ features to **documented** industry patterns; known **multimodal and raw‑stream** gaps are explicit; next engineering phase is **prioritised** (below).

---

### Phase 0 — Concept & Alignment

- 🟢 Define PhysIQ vision, scope, industries, and relationship to Pulse/Sense/Orbit.
- 🟢 Create core documentation set (PRD, design, tech, phases, industry packs, scenarios, testing, Cosmos, **research reference**).
- 🟡 Stakeholder sign‑off on first demo tenant and resourcing.

**Exit criteria:** Agreed scope + owners; research reference doc accepted as **non‑binding** technical north star.

---

### Phase 1 — Data & Modeling Foundation (Single Site)

Backend:

- 🟢 PhysIQ schema tables (`sense_sites`, `sense_assets`, `sense_asset_tags`, `sense_asset_readings`, etc.).
- 🟢 Batch ingestion endpoints (`sites`, `assets`, `readings` batch APIs).
- 🟢 **Feature computation:** z‑score heuristic anomalies in `detectAssetAnomalies` (production path); rolling aggregates still expandable per tenant.

Frontend:

- 🟢 `/physiq` navigation, sites list, site detail, asset detail (tags, readings, anomalies, sparklines).

Data:

- 🟢 Demo seed path for anomaly/heuristic demo (`demo/seed-anomaly`).

**Exit criteria:** Load a demo site; inspect assets, time‑series, and anomaly flags in UI.

---

### Phase 2 — Predictive Intelligence & PhysIQ Agent

Backend:

- 🟢 `sense_asset_predictions` and `sense_asset_anomalies` storage and basic heuristics.
- 🟢 `/physiq/agent/chat` with deterministic metrics + **Orbit agent** path + optional **embed API** path.
- 🟢 Site-level **Orbit agent settings** and **API key** generation (Sense/Pulse parity).
- 🟢 Richer scoring / ML v1 — **feature_aggregate_v1** (`health-scoring.ts`) stored beside **heuristic_v1**; primary score/events prefer aggregate when telemetry allows; asset UI shows both. *Future:* trained models per asset class / calibration (outside current tracker scope).

Frontend:

- 🟢 PhysIQ home with agent panel; site detail with Orbit agent + embed snippet.

Testing:

- 🟢 Dedicated PhysIQ accuracy harness (`physiq-accuracy.ts`) and edge smoke (`physiq-edge-runtime-smoke.ts`); both run in CI (`.github/workflows/deploy.yml`).

**Exit criteria:** Curated agent questions return **exact** numbers where deterministic; Orbit + embed paths documented.

---

### Phase 3 — Actions & Deeper Orbit Integration

- 🟢 Platform **event types** `physiq.asset.anomaly_detected` and `physiq.asset.health_degraded` (`events.ts`).
- 🟢 Gruveon **workflow** triggers from site metadata + asset **timeline** with workflow run links.
- 🟢 Expand **workflow** catalogue — `PHYSIQ_WORKFLOW_TEMPLATES` in `workflow-templates.ts`, `GET/POST /v1/physiq/workflow-templates`, install on `/physiq`.

**Exit criteria:** Anomaly or health degradation → optional workflows → visible on asset timeline.

---

### Phase 4 — Industry Packs & Multi‑Site Views

- 🟢 Industry config (`sense_projects.config.physiq_pack` + `INDUSTRY_PACK_PRESETS` in `industry-packs.ts`; project pack selector on `/physiq`).
- 🟢 **Industry filter** on sites list API and PhysIQ home (control‑tower table + compare).
- 🟢 Second (and third) industry demo tenants — `POST /v1/physiq/demo/seed-logistics` and `POST /v1/physiq/demo/seed-buildings` (sets project pack + seeds site/asset/readings; PhysIQ home buttons **Logistics demo** / **Buildings demo**).

**Exit criteria:** Switch packs; compare two sites side‑by‑side.

---

### Phase 4.5 — Edge metadata, multimodal hooks & bridges

**From `10-REFERENCE-RESEARCH-AND-PATTERNS.md` and `04-IMPLEMENTATION-PHASES.md`.**

- 🟢 Tag metadata helpers + **`physiq_meta`** on asset API; **`tag_metadata`** on readings batch; **`PATCH .../tags/:tagId`**.
- 🟢 **`raw_json`** multimodal‑lite (`blob_uri`, `origin`, `modality`) — see `11-CONNECTOR-METADATA.md`.
- 🟢 Edge vs cloud: z‑score **rescore** keeps `origin: edge` when latest reading or prior anomaly is edge‑sourced (`raw_json.origin`), and sets `cloud_rescore` on merge.

**Exit criteria:** Connector guide published (**done**); MQTT/OPC‑UA bridge batch routes (**done** — `POST /v1/physiq/bridge/mqtt`, `.../opcua`).

---

### Phase 5 — Cosmos / 3D & advanced edge (optional)

- 🟢 Read‑optimised `/physiq/cosmos/*` APIs (`industries`, `planets`, `planets/:id/sites`, `sites/:id/layout`, `sites/:id/state`).
- 🟢 Flagship **Cosmos** demo with live PhysIQ state (industry map + polling; **Lighthouse** strip with deep links, empty-state CTA, legend).
- 🟢 Optional **edge runtime** reference — `12-EDGE-RUNTIME-REFERENCE.md` + `pnpm physiq:edge-smoke` (gateway pattern; not a packaged MCU OS).

**Exit criteria:** One **lighthouse** immersive demo; edge story **optional** per tenant.

---

### Next development phase

**Suggested follow-ups:**

1. **Phase 0** — Stakeholder sign‑off on pilot tenant and resourcing (process).
2. **ML v2+** — Trained or calibrated models per asset class (optional product roadmap).
3. Optional productized **gateway container** or MCU samples (beyond `12-EDGE-RUNTIME-REFERENCE.md` + smoke).

---

### Automated MVP regression (Vision + PhysIQ layout)

PhysIQ engineering MVP above is **not the entire “Physical AI” roadmap** (e.g. full Vision floorplan LLM extraction, packaged edge OS). For **what is testable in CI today**:

- **PhysIQ:** `pnpm physiq:layout-test` (autolayout + diagram heuristics + plan validation + `physiq-layout-phase5.test.ts` HTTP routes).
- **Vision (API):** `pnpm vision:ci-test` (Phases 1–3 route tests).
- **Combined:** `pnpm test:vision-physiq-mvp` from monorepo root (runs both bundles in one Vitest invocation).

See **`docs/Gruveon/Vision/IMPLEMENTATION-STATUS.md`** for Vision phases still **not** complete (4–7, Python pipeline, rule builder UI, etc.).
