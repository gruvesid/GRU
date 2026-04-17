## Gruveon PhysIQ — Design Document (UX / Solution Design)

### 1. App naming & placement in Gruveon

- **App name (user‑facing)**: **PhysIQ**  
- **Placement**:
  - Left nav under `Gruveon` apps alongside **Pulse**, **Sense**, **Orbit**, **Vision**.
  - Route: `/physiq` with sub‑routes:
    - `/physiq/sites`
    - `/physiq/assets`
    - `/physiq/anomalies`
    - `/physiq/agent`

PhysIQ pages will reuse Gruveon’s existing layout patterns (status bar, tabs, dashboards) for **visual consistency**.

In parallel, **Cosmos** will provide an optional **3D “industry game” view** for the same data:

- Industries → planets.
- Sites → facilities on planets.
- Assets → 3D machines/devices with live state.
- Anomalies/events → visual effects and HUD overlays.

---

### 2. Information architecture

Top‑level entities:

- **Site**: factory, warehouse, hospital, building, plant.
- **Line / Area**: production line, zone, OR room, ward, floor.
- **Asset**: machine, equipment, room system (HVAC, chiller, pump, conveyor, robot arm).
- **Sensor / Tag**: specific measurement stream (e.g., `asset_123.temperature_bearing_A`).
- **Run / Batch / Shift**: time‑bounded context of production or operation.
- **Anomaly / Event**: detected out‑of‑normal behaviour.
- **Prediction**: asset health score, failure risk, process drift, etc.

Key relationships:

- `site` ↔ `lines` ↔ `assets` ↔ `sensors`
- `assets` ↔ `people` (from Keka / HRMS in Sense) via ownership / shift.
- `assets` ↔ `tickets / incidents` (Orbit flows).
- `sites` ↔ `Pulse projects` (customer / escalation context).

---

### 3. Core screens (V1/V2)

#### 3.1 PhysIQ Home / Sites overview

**Goal**: High‑level status across all configured sites.

- Status bar along top:
  - `Sites`, `Assets`, `Monitored tags`, `Current anomalies`, `Predicted failures next 7d`.
- Map / grid of sites:
  - Card per site with:
    - Health indicator (score).
    - Key KPIs (uptime, OEE, predicted failures).
    - Link to “Open in Sense” for data‑centric view.
- Quick access to **PhysIQ Agent**:
  - Question box at top: “Ask about your operations…”

#### 3.2 Site detail (Line & asset drill‑down)

Tabs for:

- **Overview**
  - High‑level KPIs, recent incidents, top risky assets.
- **Lines & Assets**
  - Table / grid: each line and asset with:
    - Health score.
    - Current state (OK / warning / critical).
    - Recent anomalies.
- **Anomalies**
  - List view of open anomalies with filters by severity, type, asset.
- **People & Signals**
  - Integration cards showing relevant Pulse escalations and HR events for that site.

#### 3.3 Asset detail

Components:

- Header with:
  - Asset name, type, criticality, location.
  - Current health score & state.
  - Last prediction time.
- Tabs:
  - **Timeline**
    - Combined view of:
      - Sensor charts (key tags).
      - Anomalies and predictions.
      - Maintenance events (Orbit tasks, CMMS).
      - Pulse escalations (if relevant).
  - **Signals**
    - Feature importance view for latest model prediction.
  - **Agent**
    - Embedded PhysIQ Agent scoped to this asset: “Why is this asset at risk?”

#### 3.4 PhysIQ Agent console

Standalone page (plus embedded panels elsewhere).

Layout:

- Left: filters/context:
  - Site, line, asset, time range, industry pack.
- Center: chat history.
- Right: result panels (charts, tables, metrics).

Design goal:

- Answers always include:
  - **Numeric summaries** (with exact numbers).
  - **Visuals** (sparkline/trend, bar chart, etc.).
  - **Action suggestions** (Orbit workflow links).

---

### 4. Interaction patterns

- **Question templates / presets**
  - E.g., “What is the current health of [Line] and top 3 risks?”, “Which assets have the highest predicted failure risk this week?”, “Where did OEE drop the most vs. last month?”
- **Drill‑through**
  - From agent answer → click metric → open Site/Asset page with filters applied.
- **Explainability toggles**
  - “Show me why” button on predictions expands a panel with:
    - Top contributing signals.
    - Comparison to normal ranges.
    - Similar past events.

#### 4.1 Staged pipeline (operator mental model)

Inspired by **automated‑driving** research that decomposes systems into **sense → model → predict → plan → act**, PhysIQ screens should make the **same progression legible** for operations (without implying vehicle control):

- **Sense:** raw tag streams, latest values, and (when present) linked media or derived metrics.
- **Understand:** feature views, golden envelopes, drift and anomaly overlays.
- **Predict:** health scores, risk buckets, horizon‑based risk statements.
- **Plan / act:** Orbit workflows, tickets, and recommendations—always **governed** and human‑approvable in early releases.

Industry packs may **hide** stages that are irrelevant (e.g., smart buildings: lighter “predict”, heavier on energy/comfort).

---

### 5. Alignment with reference platforms

From **Quartic**:

- Strong emphasis on **MVDA** (multivariate data analysis) and batch analytics.
- We mirror that with **Process Drift** and **Batch / Run anomaly** views per line.

From **Allie / FactoryGPT**:

- Conversational co‑pilot for factories (FactoryGPT).
- We align with **PhysIQ Agent**, but:
  - Answers must be backed by our own SQL / predictive models.
  - We incorporate **Pulse** people context and **Sense** ER graph.

From **AWS Physical AI framework**:

- Connect & digitize physical world → store & structure → segment & understand → simulate & train → deploy & manage → edge ops.
- PhysIQ UI is designed so that:
  - “Connect & digitize” shows up as configuration flows (mapping tags, sites, assets).
  - “Segment & understand” is visible in process/asset analytics.
  - “Deploy & manage” shows up as status/health of models and data pipelines.

From **AWS + Omniverse / digital twin**:

- For initial phases, we keep to **2D dashboards and graphs**.
- In future, we can design an optional “3D twin” panel that surfaces Sense/PhysIQ metrics on top of a spatial view, following Omniverse on AWS patterns.

From **robotics / ROS ecosystems** (conceptual, not a runtime dependency):

- **Modularity:** treat ingestors and scorers as swappable building blocks (like ROS nodes).
- **Pub‑sub semantics:** multiple producers can feed one asset; PhysIQ shows **merged timelines** and **source attribution** in tag metadata.
- **Edge:** operator UI may label signals as **edge‑processed** vs **cloud‑confirmed** when metadata is present.

From **IKA / RWTH “A‑model”** (automated driving pedagogy):

- Use the **A‑model** only as a **communication scaffold** for stakeholders: same vocabulary for automotive, AMR, and factory digitalisation pilots.

---

### 6. Design principles

- **Grounded**: every AI statement should be traceable to a data source (table, metric, or model).
- **Familiar**: UX re‑uses Gruveon patterns from Pulse/Sense dashboards and Orbit flows.
- **Layered complexity**: default views simple (status, top issues); advanced users can open deeper analytics layers and model diagnostics.
- **Industry‑agnostic core, industry‑specific skins**: same core IA, but different labels / KPIs per industry pack (e.g., “batch” vs “shipment” vs “procedure”).

