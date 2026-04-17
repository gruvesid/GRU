## Gruveon PhysIQ — Industry Packs

This document summarises how PhysIQ can be positioned and configured across industries, inspired by platforms like Quartic, Allie, AWS Physical AI solutions, and edge AI vendors.

### 1. Manufacturing (discrete / batch / hybrid)

**Use cases**

- Predictive maintenance on bottleneck machines (fillers, packaging lines, mixers, extruders).
- Batch MVDA‑style process monitoring (like Quartic’s Batch MVDA).
- Quality drift detection and golden‑batch comparison.

**Example questions PhysIQ should answer**

- “Which machines are most likely to fail in the next 7 days and why?”
- “Which batches this week deviated most from golden‑batch behaviour?”
- “Where did OEE drop the most vs. last month, and what were the drivers?”

**Demo scenario idea**

- Simulated site with 2 lines:
  - Line A (bottling/packing) with known intermittent failures.
  - Line B (mixing) with occasional process drift.
- Show:
  - Real‑time dashboards.
  - Anomaly detection.
  - Predictive scores.
  - PhysIQ Agent narrative: “What changed in the last 24h?”

---

### 2. Logistics & Warehousing

**Use cases**

- Conveyor health and sorting system reliability.
- Dock utilisation and SLA risk for shipments.
- Cold‑chain temperature anomalies in storage areas.

**Example questions**

- “Which conveyors show rising failure risk based on vibration/temperature?”
- “Which docks are most congested and causing SLA breaches?”
- “Have there been any temperature excursions for high‑value SKUs this week?”

**Demo scenario**

- Single demo warehouse:
  - Assets: conveyors, sorters, chillers, dock doors.
  - Data: load, speed, jam events, temperature.
  - Show: anomaly alerts + Orbit workflow trigger (open incident, alert supervisor).

---

### 3. Smart Buildings & Campuses

**Use cases**

- HVAC optimisation and energy management.
- Occupancy‑based comfort and safety.
- Critical systems monitoring (elevators, generators, UPS).

**Example questions**

- “Which buildings have the highest abnormal energy usage vs. occupancy?”
- “Which zones frequently fall outside temperature/humidity comfort bands?”
- “What is the health of our critical backup power systems?”

**Demo scenario**

- Campus with 3 buildings:
  - Sensors: temp, humidity, CO₂, power meters, elevator events.
  - PhysIQ Agent: “Where are we overspending energy without benefit?”

---

### 4. Healthcare & Labs

**Use cases**

- Lab equipment uptime (centrifuges, analyzers, incubators).
- Cold storage monitoring (freezers, fridges, cryo units).
- OR / ICU environment monitoring (air changes, pressure, temp).

**Example questions**

- “Which labs or rooms have the most frequent equipment alarms?”
- “Show any freezer with temperature excursions in the last 30 days.”
- “Which devices should we proactively service this month?”

**Demo scenario**

- One hospital/lab site:
  - Assets: freezers, incubators, analyzers.
  - Connect anomalies to Orbit tasks (“Create service ticket”).

---

### 5. Energy & Utilities

**Use cases**

- Substation and transformer health monitoring.
- Pump / compressor stations predictive maintenance.
- Renewables (solar/wind) asset performance anomalies.

**Example questions**

- “Which substations are at highest risk based on temperature/load history?”
- “Where did energy production underperform vs. expected models this week?”

**Demo scenario**

- One simplified grid / plant:
  - Assets: transformers, pumps, turbines.
  - Data: load, temp, vibration.

---

### 6. Automotive, AMR & robotics‑adjacent operations

**Positioning:** PhysIQ is **not** an autonomous‑driving or ROS product, but many **factories and test tracks** run ROS‑adjacent stacks for AMRs, cobots, and proving‑ground instrumentation. This pack maps those environments to the **same** asset/tag/anomaly model.

**Use cases**

- Proving ground or lab **fleet health** (compute pods, sensor rigs, charging infrastructure).
- **Vibration and thermal** monitoring on test equipment shared with vehicle programmes.
- **Perception pipeline KPIs** ingested as **derived tags** (e.g., detector latency, false‑positive rate, segmentation IoU summaries)—not raw point clouds in V1.

**Example questions**

- “Which test assets showed abnormal thermal or vibration patterns during last night’s run?”
- “Which lines have the highest anomaly rate on environmental chambers this week?”
- “Summarise edge‑originated alerts vs cloud‑confirmed anomalies for Site X.”

**Flexibility notes**

- Supports **A‑model** storytelling for exec briefings (see `10-REFERENCE-RESEARCH-AND-PATTERNS.md`).
- Pair with **Cosmos** for a **game‑like** visual of sites as “facilities” without implying vehicle control.

---

### 7. Healthcare — embedded / triage patterns (labs & point‑of‑care devices)

Extend §4 with patterns from **embedded medical ML**: fast **on‑device** screening, cloud **audit** and trending.

**Use cases**

- Device‑side **triage** scores replicated in PhysIQ for compliance comparison.
- Lab instruments where **firmware** emits compact alarms; PhysIQ stores **both** edge and cloud evaluations.

**Example questions**

- “List assets where edge‑flagged anomalies disagreed with cloud rescoring in the last 7 days.”
- “Which devices exceed false‑alarm budget this month?”

**Demo scenario**

- Pair cold‑chain tags with **dual‑path** metadata (`origin: edge` vs `origin: cloud`) in anomaly details.

