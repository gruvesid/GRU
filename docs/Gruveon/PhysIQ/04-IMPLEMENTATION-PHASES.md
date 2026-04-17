## Gruveon PhysIQ — Implementation Plan (Phases)

### Phase 0 — Concept & alignment

- Finalise **product name** and positioning with stakeholders.
- Agree on **first hero industry** (recommended: `Industrial & Manufacturing` with Keka HRMS + Keka connector already in place) and one flagship site.
- Select **pilot assets**:
  - 1–2 critical machines in a manufacturing‑like dataset.
- Capture available OT / historian data for prototype.

Deliverables:

- Signed‑off PRD.
- Short deck summarising concept for execs and sales.

---

### Phase 1 — Data & modeling foundation (single site, single industry)

Scope:

- Implement PhysIQ schema tables (`sense_sites`, `sense_assets`, `sense_asset_tags`, `sense_asset_readings`, etc.).
- Build **batch ingestion** path for:
  - Asset master data.
  - Time‑series readings (CSV/API).
- Build basic **feature pipeline**:
  - Rolling aggregates.
  - Per‑sensor anomaly z‑scores.
- Build **simple UI**:
  - Sites list.
  - Site → Assets list.
  - Asset → simple timeline with raw tags and anomaly flags.

Out of scope in this phase:

- Predictive health scores.
- Agent chat.

Milestones:

- M1: Schema migration and ingestion POC for demo plant.
- M2: First dashboards loaded with real or realistic data.

---

### Phase 2 — Predictive intelligence & core PhysIQ Agent

Scope:

- Implement:
  - `sense_asset_predictions` and `sense_asset_anomalies` tables.
  - Offline model training notebooks (outside repo initially).
- Implement anomaly detection for:
  - Selected pilot tags (e.g., temperature, vibration).
- Implement first predictive model:
  - Health score / simple failure risk for 1 asset type.
- Implement **PhysIQ Agent** backend:
  - New `/physiq/agent/chat` endpoint.
  - Planning logic to answer small set of **template questions**:
    - “How many employees/units…” style operations questions.
  - Use same pattern that already works for Sense/Pulse accuracy (grounding + refine).

Frontend:

- Agent console page.
- Embeds in asset detail.

Milestones:

- M3: First predictions stored and visible in UI.
- M4: Agent successfully answers 5–10 curated pilot questions with exact numbers.

---

### Phase 3 — Actions & Orbit integration

Scope:

- Define standard **event types**:
  - `physiq.asset_anomaly_detected`.
  - `physiq.asset_health_degraded`.
- Integrate into **Orbit**:
  - Triggers for above events.
  - Starter workflows (“Open maintenance ticket”, “Notify Slack/Teams channel”).
- UI:
  - Show linked Orbit tasks on asset timeline.

Milestones:

- M5: End‑to‑end flow:
  - Sensor data → anomaly → Orbit workflow → user sees alerted status in PhysIQ and Orbit.

---

### Phase 4 — Industry packs & multi‑site support

Scope:

- Define **industry config objects** (e.g., JSON) to:
  - Map priority KPIs.
  - Define naming & terminology (batch vs. shipment vs. procedure).
- Implement **multi‑site views**:
  - Cross‑site dashboards.
  - Filters by industry / customer.

Milestones:

- M6: Manufacturing pack ready with at least 2–3 templates (predictive maintenance, process drift, scrap analysis).
- M7: Second industry pack (logistics or buildings) with adapted metrics.

---

### Phase 4.5 — Edge metadata, multimodal hooks & integration bridges

Scope (follows research alignment in `10-REFERENCE-RESEARCH-AND-PATTERNS.md`):

- **Tag/asset metadata contract:** implement or document standard keys for `edge_tier`, `modality`, `uplink_policy`, and `source_bridge` (MQTT / OPC‑UA / REST first; ROS bridge as optional adapter).
- **Multimodal path:** define blob storage convention + URI references on tags/readings for vision / point‑cloud **summary** metrics (not full raw video in OLTP DB).
- **Duplicate suppression:** edge vs cloud anomaly reconciliation rules in `details_json`.
- **Developer guide:** how external robotics stacks (including ROS‑based labs) **normalize** into PhysIQ without forking the app.

Milestones:

- M7a: Metadata contract published and used in at least one pilot connector.
- M7b: One **multimodal‑lite** demo (e.g., vision OK/NG counts as a tag series).

---

### Phase 5 — Advanced Physical AI (digital twins, Cosmos, optional edge runtime)

Scope (future):

- Evaluate **edge deployment** for low‑latency anomaly detection (gateway and, later, MCU‑class summaries).
- Optional integration with:
  - **AWS + Omniverse** style digital twin for one demo environment.
  - **Cosmos** 3D “industry game” view (see `08-COSMOS-INTEGRATION.md`).
  - 3D or schematic visualisation that shows real‑time metrics over a virtual line/plant.

Milestones:

- M8: One “lighthouse” client / demo with richer twin & edge story.
- M9: Cosmos flagship demo with live PhysIQ state (see progress tracker).

