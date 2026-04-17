## Gruveon PhysIQ — Scenario & Demo Document

This document is for **client demos** and **internal enablement**, showing how to tell the PhysIQ story across industries.

**Implementation guide:** For API routes, UI steps, testing commands, Physical AI vs Predictive AI mapping, and a consolidated scenario table, see **`13-SCENARIO-IMPLEMENTATION-GUIDE.md`**.

**E2E testing (Sense/Pulse style):** Progress tracker, UI paths, narrative status, smoke script — **`14-TESTING-SCENARIOS.md`**.

### When is the application ready to build or run these scenarios?

You can treat readiness in **three layers**:

**1. Ready now — engineering baseline (build & rehearse demos)**

The repo is in shape to **rehearse** scenario *flows* on a dev or staging stack when:

- **CI is green** on `main` (tests, lint, `physiq:accuracy`, `physiq:edge-smoke`).
- You run **`pnpm install`**, start **API + web** (and any required services per your env), and log in.
- A **Sense project** exists; PhysIQ **sites / assets / tags / readings** are present (use **PhysIQ** header actions: Manufacturing / Logistics / Buildings demo, or your own ingest via batch APIs / bridges).
- **Core paths work**: `/physiq` (control tower, agent starter), site and asset detail (tags, sparklines, dual health models), **Run anomaly detection** on an asset, **Cosmos** with `?planet=physiq` / `?site=<uuid>`, optional **workflow template install** and site metadata for Gruveon triggers.

At this level you can **script walkthroughs**, show **deterministic agent answers**, live **Cosmos industry map**, and **edge-origin** behaviour using the edge smoke / bridge docs — even if the *wording* of a scenario still mentions future UI names (e.g. “Process Drift dashboard”) that are storyboard-level.

**2. Ready for “full story” demos (closer to the written narratives)**

The **written stories** often assume:

- Enough **historical or continuous** telemetry for charts and multi-tag views to look credible.
- **Orbit** agents and workflows configured where the story says “Create maintenance plan” or “quality investigation”.
- For **free-form** agent answers beyond deterministic metrics, the same **Orbit / LLM** setup you use elsewhere in Gruveon.

So: the **platform hooks are ready**; **content and data depth** determine how convincing each scenario line is.

**3. Ready for production pilot scenarios**

Treat as **go-live** when **Phase 0** items in `09-PROGRESS-TRACKER.md` are satisfied (stakeholder sign-off, tenant, resourcing) **and** your environment meets security, monitoring, and data governance for the pilot sites.

---

### Scenario 1 — Factory AI Co‑pilot (inspired by Quartic & Allie)

**Industry**: Discrete manufacturing  
**Hero user**: Plant manager  

**Backend seed (dev/demo)** — `POST /v1/physiq/demo/seed-scenario-1-factory` creates **Gruve Keka Plant** with two lines and five assets, runs anomaly detection and health scoring, and sets the **manufacturing** industry pack. On the web, use the **Scenario 1: Factory co-pilot** button on `/physiq`. Test procedure: `13-SCENARIO-IMPLEMENTATION-GUIDE.md` section **6.4**.

**Story**

1. Plant manager opens **PhysIQ → Sites** and sees:
   - Site “Gruve Keka Plant” with health score 78/100.
   - Status bar: “3 critical assets”, “5 anomalies in last 24h”.
2. Drills into site:
   - Line 1 shows health 65 (warning) vs. Line 2 at 90 (healthy).
3. Opens **PhysIQ Agent** and asks:
   - “Why is Line 1 at risk this week?”
4. Agent responds:
   - “Line 1 health is 65 due to three high‑risk assets: Filler‑01, Conveyor‑03, Packer‑02. Filler‑01 has rising vibration (+40% vs. baseline) and temperature spikes… Predicted failure risk for Filler‑01 in next 7 days is HIGH.”
   - Shows chart with last 7 days of sensor data and anomalies.
5. Manager clicks “Create maintenance plan”:
   - Orbit workflow opens a planned maintenance ticket, schedules downtime slot, and notifies team.

**Key messages**

- PhysIQ uses **real signals**, not only text.
- It combines **OT data** with **Sense** (asset model) and **Orbit** (actions).

---

### Scenario 2 — Quality & Process Drift (Quartic‑style MVDA)

**Industry**: Batch manufacturing (e.g., pharma / food)  
**Hero user**: Process engineer  

**Story**

1. Engineer selects site and opens **Process Drift dashboard**.
2. Sees:
   - Batch list with anomaly scores.
   - One batch flagged red (score 0.95).
3. Opens detailed view:
   - Multi‑tag chart vs. golden batch (temperature, pressure, flow).
4. Asks PhysIQ Agent:
   - “Explain why Batch 2026‑04‑01‑A is anomalous vs. our golden batch.”
5. Agent:
   - “Between 00:35 and 00:52, temperature was 3.2°C above the golden envelope while flow dropped by 8%. This pattern matches past deviations that led to viscosity issues.”
6. Engineer triggers a **quality investigation** via Orbit template.

**Key messages**

- Multi‑sensor context, similar to **Batch MVDA**.
- PhysIQ Agent can talk in **process language**, not just raw tags.

---

### Scenario 3 — Smart Warehouse Reliability

**Industry**: Logistics / warehousing  
**Hero user**: Reliability engineer  

**Story**

1. Reliability engineer views **Assets** page:
   - Conveyors, sorters, dock doors.
2. Asks:
   - “Which conveyors are likely to fail in the next 7 days?”
3. Agent replies with list sorted by risk, showing:
   - “Conveyor‑05: risk HIGH (elevated motor current, bearing temperature).”
4. Clicking Conveyor‑05 opens asset view:
   - Timeline shows jam events, spikes in current and temperature.
5. Engineer triggers “Inspect conveyor before next shift” Orbit workflow.

**Key messages**

- Cross‑industry reuse of PhysIQ with different labels/metrics.

---

### Scenario 4 — Smart Building & Energy Optimisation

**Industry**: Buildings / campuses  
**Hero user**: Facilities manager  

**Story**

1. Facilities manager opens PhysIQ for campus:
   - Sees energy KPIs and comfort indicators per building.
2. Asks:
   - “Where are we wasting the most energy this week?”
3. Agent:
   - “Building C is using 22% more energy than expected vs. occupancy; HVAC runs at night with near‑zero occupancy…”
4. Drill‑down:
   - View schedules vs. occupancy vs. energy.
5. Creates an Orbit task to adjust schedules and notify building ops.

**Key messages**

- Shows PhysIQ as a **cross‑domain intelligence layer**, not just factory‑specific.

---

### Scenario 5 — Healthcare / Lab Equipment Uptime

**Industry**: Healthcare / labs  
**Hero user**: Biomed / lab operations lead  

**Story**

1. User sees overview of lab equipment health:
   - Freezers, incubators, analyzers.
2. Asks:
   - “Have we had any freezer temperature excursions in the last 30 days?”
3. Agent:
   - “Two freezers exceeded temperature thresholds for more than 10 minutes…”
   - Provides timestamps and severity.
4. User opens asset detail, reviews anomaly.
5. Creates Orbit workflow to:
   - Document deviation.
   - Trigger inspection / calibration.

**Key messages**

- Strong story for **compliance and auditability**.

---

### Scenario 6 — Robotics test cell & AMR reliability (ROS‑adjacent, not ROS‑dependent)

**Industry**: Automotive / industrial robotics R&D  
**Hero user**: Test‑cell lead or robotics programme manager  

**Story**

1. A **vehicle‑programme** partner runs cobots and AMRs in a pilot hall; stacks may use ROS internally, but Gruveon only receives **normalized streams** (MQTT/REST) into PhysIQ.
2. PhysIQ shows **site health** for the hall: chargers, environmental chambers, air supply, and **compute gateways** (edge tier metadata visible).
3. Test lead asks:
   - “Which assets produced edge‑originated anomalies last night that are still unacknowledged?”
4. Agent replies with a **merge‑aware** list (edge vs cloud), links to Orbit tasks for maintenance.
5. Executive view uses **A‑model** language (sense → predict → act) in the narrative for **board‑level** demos.

**Key messages**

- PhysIQ **scales** from traditional OT to **robotics‑heavy** environments without shipping ROS.
- **Cosmos** can later show the hall as a **facility** on an industry “planet” for immersive demos.

---

### Scenario 7 — Edge GPU + MCU: two‑tier anomaly story

**Industry**: Logistics / warehousing or harsh‑environment manufacturing  
**Hero user**: Reliability engineer  

**Story**

1. **Gateway tier** runs heavier screening on vibration FFT summaries; **MCU tier** on conveyors reports IMU‑style motion classes (TinyML pattern).
2. PhysIQ ingests **both** as tags with different `edge_tier` metadata.
3. Engineer asks:
   - “Show me false positives: edge‑critical alerts that cloud rescored as low severity.”
4. Dashboard shows reconciliation and **tuning** recommendations for thresholds.
5. Orbit workflow opens a **threshold review** task for the controls partner.

**Key messages**

- Mirrors **Jetson + Arduino** style splits from robotics literature, applied to **industrial** reliability.
- Supports **robust** deployment where bandwidth or power is limited.

---

### Scenario 8 — Vision / inspection line (multimodal‑lite)

**Industry**: Discrete manufacturing  
**Hero user**: Quality engineer  

**Story**

1. Vision system publishes **OK/NG counts** and **defect class histograms** per hour as derived tags (not raw frames).
2. PhysIQ correlates **NG rate** with **upstream** temperature/pressure tags.
3. Engineer asks:
   - “Did NG rate spike before or after the temperature drift on Line 2?”
4. Agent responds with **time‑aligned** charts and cites **exact** windows.
5. Quality opens a **golden‑batch** comparison in Sense dashboards.

**Key messages**

- **Semantic segmentation** and **occupancy** concepts from autonomous‑driving research map to **process envelopes** and **zone health** in PhysIQ—even without storing video in the DB.

---

### Scenario 9 — Mobile medical triage parity (lab / device governance)

**Industry**: Healthcare / labs  
**Hero user**: Biomed quality lead  

**Story**

1. Inspired by **embedded medical ML** workflows: a portable analyser runs **on‑device** screening; PhysIQ receives **both** the device summary and the **cloud** rescoring job.
2. Quality lead asks:
   - “List devices where edge and cloud severity disagreed this week.”
3. Audit trail shows **model version** and **timestamp** for each path.
4. Orbit workflow triggers **recalibration** checklist when disagreement rate exceeds policy.

**Key messages**

- Same **dual‑path** pattern as industrial edge—**governance** and **audit** first.

