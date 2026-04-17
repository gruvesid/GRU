## Gruveon PhysIQ — Product Requirements Document (PRD)

### 1. Product summary

- **Product name**: Gruveon PhysIQ (working name)  
- **Tagline**: Physical & predictive AI co‑pilot for operations.  
- **Goal**: Give operations, engineering, and leadership a unified AI that can **sense, predict, and explain** what is happening in the physical world (plants, warehouses, buildings, equipment) by combining:
  - OT data (sensors, PLCs, SCADA, cameras, machines)
  - IT/enterprise data already in **Sense** (HRMS, CRM, ERP, HR, tickets)
  - Signals and conversations in **Pulse**
  - Automation flows in **Orbit**

PhysIQ should feel to users like **FactoryGPT / BuildingGPT / FleetGPT**, but backed by **exact metrics and predictive models**, not just text.

---

### 2. Personas & jobs‑to‑be‑done

#### 2.1 Personas

- **Ops / Plant Manager**
  - Owns uptime, throughput, quality, safety, energy.
  - Needs a “single pane” across lines / plants and an AI assistant to answer “what, why, what next”.
- **Process / Manufacturing Engineer**
  - Tunes parameters, reduces variability, runs experiments.
  - Needs multivariate views across sensors, batches, and quality KPIs.
- **Maintenance Lead / Reliability Engineer**
  - Owns planned vs unplanned downtime, repairs, spare parts.
  - Needs predictive maintenance scoring and actionable alerts.
- **Quality / Compliance Lead**
  - Owns quality escapes, deviations, and audits.
  - Needs traceability and early warnings of drift.
- **Digital / Data / AI Lead**
  - Owns data / AI strategy.
  - Needs a unified architecture and configurable models, not point solutions.

Secondary:

- **C‑level sponsor (COO, VP Ops)** who needs KPI dashboards and narrative insights.
- **IT / OT lead** who cares about integrations, security, and edge deployment.

#### 2.2 Jobs‑to‑be‑done (JTBD)

1. **Predict and prevent downtime**
   - JTBD: “When we are running production, I want to know which assets are likely to fail soon and why, so I can plan maintenance before it impacts customers.”
2. **Detect quality and process drift early**
   - JTBD: “When a process starts drifting (temperature, pressure, composition), I want to be alerted with root cause candidates, before we produce scrap or violate compliance.”
3. **Explain performance in natural language**
   - JTBD: “When an executive asks ‘why is output down this week’, I want the AI to analyze OT + IT + Pulse signals and give a precise explanation and recommended actions.”
4. **Monitor multi‑site operations**
   - JTBD: “When I manage several sites, I want a unified view of health, risks, and anomalies, and I want to drill down by plant, line, asset, SKU, team.”
5. **Run what‑if and scenario questions**
   - JTBD: “When I consider changes (e.g., speed, staffing, recipe), I want AI to simulate impacts using historical data / models, and summarise expected changes.”

---

### 3. High‑level capabilities (V1 – V3)

#### V1 — Foundations (single site, read‑only, explainable)

- **Data connectors**
  - Ingest time‑series OT data (e.g., MQTT, OPC‑UA, CSV exports, historian dumps).
  - Map OT assets and tags into Sense schema (tables like `assets`, `asset_readings`, `sites`, `lines`, `batches`).
- **Unified entity graph**
  - Extend existing Sense ER graph to add `asset`, `line`, `site`, `sensor_tag`, `batch/run`, and link them to:
    - People (employees, teams from Keka HRMS)
    - Customers / accounts (from Pulse projects, CRM)
    - Tickets / incidents (from Orbit or external tools)
- **PhysIQ Agent (read‑only coach)**
  - Chat UI built on top of **SenseChatPanel**, with presets for operations questions:
    - “What is the current health of Line 3 this week and why?”
    - “Which assets are most at risk of failure in the next 7 days?”
  - Answers must be grounded in:
    - Time‑series aggregates (min/max/avg, trend)
    - Event logs and Pulse signals (escalations, risk)
    - Exact values, with links to dashboards (Sense) or Pulse views.
- **Core dashboards**
  - **Operations Overview**: uptime, throughput, scrap, alarms, by site/line.
  - **Asset Health**: top N critical assets, with recent anomaly history.
  - **Incident Timeline**: aligned view of downtime events vs. Pulse escalations vs. people/shift data.

#### V2 — Predictive & prescriptive intelligence

- **Predictive asset health models**
  - Supervised models for specific asset types (pumps, motors, compressors, chillers, ovens, conveyors, etc.).
  - Outputs:
    - **Health score 0–100**
    - **Remaining useful life (RUL)** bucket
    - **Top contributing signals** (e.g., vibration on bearing X, temperature Y)
- **Process & quality anomaly detection**
  - MVDA / multivariate anomaly scores per batch / time window.
  - Early warnings when process runs outside learnt “good operating envelope”.
- **Action playbooks (via Orbit)**
  - For each risk type, tie prediction → Orbit workflow:
    - Open maintenance job in CMMS / ITSM
    - Notify responsible engineer / chat room
    - Adjust machine parameters via connector (where allowed)
- **Agentic explanations**
  - PhysIQ Agent explains **why** a prediction was made:
    - Shows top drivers, charts, and references to data.
    - Explains in business language (“Increased motor temp and vibration for 3 days on Pump 4…”).

#### V3 — Multi‑site, multi‑industry packs & physical twins

- **Industry packs**
  - Manufacturing (discrete / batch / hybrid)
  - Logistics & warehousing
  - Smart buildings / campuses
  - Healthcare & labs
  - Energy / utilities
- **Multi‑site operations center**
  - “Control tower” view across all configured sites and industries.
- **Digital twin integrations (future)**
  - Optional: integrate with **Omniverse‑style** 3D twins for flagship clients using AWS + Omniverse patterns.
  - For early phases, keep digital twin **conceptual**, via Sense dashboards and topology graphs.

---

### 4. Non‑goals (for now)

- Not building our own historian or SCADA replacement.
  - We integrate with existing systems and store curated, down‑sampled views in Sense.
- Not fully autonomous control from day one.
  - Early phases use **human‑in‑the‑loop** for any actuation.
- Not a low‑level MLOps platform for arbitrary models.
  - We will offer **opinionated patterns and templates** for predictive maintenance and process monitoring.
- Not shipping or requiring **ROS/ROS2** inside Gruveon.
  - We remain **integration‑friendly**: MQTT, OPC‑UA, REST, and optional bridges can normalize robotics or ROS‑based plants into PhysIQ’s asset/tag model (see `10-REFERENCE-RESEARCH-AND-PATTERNS.md`).

---

### 4.1 Robustness themes (from robotics & embedded‑AI research)

To support **automotive / robotics‑adjacent** and **health‑lab** scenarios without fragmenting the product:

- **Staged pipeline (A‑model analogue):** every industry pack declares which stages apply: perceive streams → derive features → predict risk/drift → recommend or trigger governed actions (Orbit).
- **Edge flexibility:** tags and assets must support metadata for **edge tier** (cloud vs gateway vs MCU), **latency budget**, and **uplink policy** (raw vs aggregates)—enabling Jetson‑class preprocessing and TinyML‑style triage patterns described in common robotics and embedded‑ML literature.
- **Multimodal‑ready ingestion:** scalar series first; tags may attach **blob / URI references** (e.g., derived vision scores, point‑cloud summary metrics) so perception‑heavy use cases do not require a separate product.

---

### 5. Functional requirements (condensed)

1. **Asset & sensor modeling**
   - Define assets, locations, sensor tags, hierarchies (site → line → cell → asset).
   - Map tags to physical units and roles (temp, pressure, speed, current, vibration, etc.).
   - Optional: tag/asset metadata for **edge tier**, **source system** (e.g., historian, MQTT, ROS bridge), and **modality** (scalar, vision score, IMU summary, LiDAR-derived metric).
2. **Data ingestion**
   - Batch imports (CSV / API) for POC.
   - Streaming connectors for production (MQTT/OPC‑UA) — design now, implementation later phase.
3. **Feature store & signal processing**
   - Windowed features (rolling avg, std dev, deltas, trends).
   - Outlier flags.
4. **Prediction & scoring**
   - Health & anomaly scores at:
     - asset, line, site, batch levels.
5. **Alerts & actions**
   - Thresholds, alert routing, integration to Orbit.
6. **Agent**
   - Natural‑language Q&A over metrics and predictions with exact numeric grounding.

Details for each of these will be elaborated in `03-TECHNICAL-ARCHITECTURE.md` and `04-IMPLEMENTATION-PHASES.md`.

---

### 6. Success metrics (internal)

- **Short‑term (pilot)**
  - 2–3 live POCs in different industries.
  - Time‑to‑first‑value < 4 weeks from raw data dump.
- **Medium‑term**
  - Demonstrated **10–20% reduction in unplanned downtime** on at least one asset class.
  - Demonstrated **early detection** of at least 1 quality drift / anomaly that would otherwise be missed.
- **Product usage**
  - Agents used weekly by ops teams.
  - Dashboards embedded into existing Gruveon app navigation.

