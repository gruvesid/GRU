## PhysIQ — External research patterns & gap analysis

This document captures **reference architectures** from industry research (autonomous systems, embedded ML, academic courseware) and maps them to **Gruveon PhysIQ** so we build a **robust, flexible** platform without over‑committing to a single vendor stack.

**Sources reviewed (conceptual alignment, not product endorsements):**

- ROS / ROS2 setup and pub‑sub patterns for autonomous systems ([Part 1 — ROS2 setup](https://www.linkedin.com/pulse/robot-operating-system-autonomous-vehicles-part-1-ros2-siong)).
- Perception for autonomous driving: cameras, LiDAR, semantic segmentation, object detection, occupancy grids ([Part 2 — vehicle perception](https://www.linkedin.com/pulse/robot-operating-system-autonomous-vehicles-part-2-vehicle-siong)).
- Edge modules: NVIDIA Jetson‑class compute and ROS containers ([Part 3 — Jetson Nano](https://www.linkedin.com/pulse/robot-operating-system-autonomous-vehicles-part-3-edge-siong/)); TinyML / IMU on microcontrollers ([Part 3 Ep2 — Arduino](https://www.linkedin.com/pulse/robot-operating-system-autonomous-vehicles-part-3-edge-siong-1c)).
- Embedded ML on mobile for medical imaging (scaling models, TFLite) ([Embedded ML — medical](https://www.linkedin.com/pulse/embedded-machine-learning-scaling-deep-models-medical-siong-nhi8c)).
- Real‑time anomaly detection on device ([Medical images — embedded](https://www.linkedin.com/pulse/real-time-anomaly-detection-medical-images-using-embedded-siong-hbgpc)).
- Academic framing of automated driving along the **A‑model** ([IKA RWTH — Automated Driving course](https://www.ika.rwth-aachen.de/en/studies/lectures/automated-driving.html)).

---

### 1. IKA “A‑model” → PhysIQ logical pipeline

The A‑model (IKA / RWTH Aachen) structures automated driving from **sensor‑side world modelling** (left side of the “A”) through to **planning and actuation** (right side). PhysIQ is not an AV stack, but we use the **same decomposition** for operations intelligence:

| A‑model stage (conceptual) | PhysIQ equivalent (now / planned) |
|----------------------------|-----------------------------------|
| Sense & perceive (raw sensor streams) | `sense_asset_readings`, `raw_json` on tags; future: media / point‑cloud references |
| Understand & model (semantics, grids, objects) | Feature snapshots, golden envelopes, drift scores, anomaly records |
| Predict (behaviour / environment) | `sense_asset_predictions`, risk buckets, RUL |
| Plan & decide | PhysIQ Agent + human‑in‑the‑loop; Orbit workflows for approvals |
| Actuate | Orbit actions, tickets, APIs (no closed‑loop machine control in V1) |

**Design principle:** every industry pack should declare which **stages** are in scope (e.g., buildings: heavy on “sense/predict”, light on “actuate”; manufacturing: full chain with strict governance on actuation).

---

### 2. ROS‑style flexibility without mandating ROS

ROS emphasizes **nodes**, **topics**, and **pub‑sub** for modular robotics. PhysIQ targets **OT + IT** operators who may never run ROS.

**How we stay flexible:**

- **Logical streams, not ROS topics:** map physical feeds to `sense_asset_tags` with stable IDs; treat each tag (or grouped tag set) as a logical “topic”.
- **Optional bridge (future):** a connector can subscribe to ROS/MQTT/OPC‑UA and normalize into PhysIQ tables—same storage whether the source is a robot controller or a historian.
- **Composable “nodes”:** backend jobs (feature extractors, scorers) should be **small, replaceable units** (mirroring ROS nodes) even if implemented as workers in the Gruveon API.

**Gap (documented):** we do not ship a ROS runtime; we **abstract** the integration contract (streams → assets/tags → features → predictions).

---

### 3. Edge tiers (Jetson‑class vs microcontroller)

Research articles highlight **two edge patterns**:

1. **GPU SBC / Jetson‑class:** run containers, ROS, deep perception models, Jupyter‑style iteration.
2. **MCU / TinyML:** IMU streams, gesture or vibration classifiers, extreme power/size constraints; TFLite Micro–style deployment.

**PhysIQ mapping:**

| Tier | Typical hardware | PhysIQ role |
|------|------------------|-------------|
| Cloud / central | Gruveon API | Aggregation, cross‑site reasoning, Orbit, audit |
| Edge “heavy” | Industrial PC, Jetson, similar | Optional: local feature prep, buffering, first‑pass anomaly screen |
| Edge “tiny” | MCU, BLE sensor | Optional: quantized models; uplink summaries only |

**Gap (closing in architecture):** tag metadata should carry `edge_tier`, `sampling_policy`, and `uplink_contract` (raw vs aggregate only) so one platform supports both research‑lab and production deployments.

---

### 4. Perception modalities (camera, LiDAR, RF, IMU)

Industry perception stacks use **RGB**, **LiDAR point clouds**, **radar**, and **IMU** fusion. PhysIQ today is strongest on **scalar time series** (temp, vibration, current).

**Gaps & mitigations:**

- **Gap:** No first‑class point‑cloud or video store in V1.  
  **Mitigation:** use `raw_json` / external object storage URIs on tags; treat “segmentation output” as **derived scalar or categorical series** ingested like any other tag.
- **Gap:** No native 3D perception UI in V1.  
  **Mitigation:** Cosmos + asset metadata for **facility‑level** spatial context; detailed 3D is a later pack.
- **Opportunity:** “Occupancy grid” and “semantic grid” concepts align with **process envelopes** and **zone‑level** anomaly scoring (already directionally in PRD for MVDA).

---

### 5. Embedded medical ML → industrial / lab parity

Embedded medical articles stress **model compression** (TFLite), **on‑device latency**, and **triage** before expert review. The **same pattern** applies to:

- Lab equipment (fast on‑device check, cloud for audit and trends).
- Line‑side vision inspection (edge OK / NG signal; cloud for SPC and root cause).
- Safety‑critical alarms (local latch + cloud notification).

**PhysIQ implication:** support **dual‑path scoring** in architecture—edge‑originated events must be **mergeable** with cloud recomputation for compliance.

---

### 6. Summary: robustness & flexibility checklist

- **Modular pipeline:** A‑model stages explicit in config and UI copy.
- **Multi‑edge:** metadata for tier, latency budget, and uplink policy.
- **Multimodal‑ready:** tags can reference blobs; derived features stay tabular.
- **Human‑in‑the‑loop actuation:** consistent with IKA safety framing and Gruveon non‑goals.
- **Research continuity:** ROS / Jetson / TinyML are **integration patterns**, not forks of PhysIQ core.

---

### 7. Document index

Related PhysIQ docs updated to reflect this research pass:

- `00-OVERVIEW.md` — positioning and references.
- `01-PRD.md` — requirements for pipeline modularity and edge metadata.
- `02-DESIGN.md` — stage‑aware UX and operator mental model.
- `03-TECHNICAL-ARCHITECTURE.md` — A‑model mapping, edge contracts, multimodal hooks.
- `04-IMPLEMENTATION-PHASES.md` — phased delivery of edge and multimodal gaps.
- `05-INDUSTRY-PACKS.md` — automotive / robotics / AMR angles.
- `06-SCENARIOS.md` — new demo narratives.
- `07-TESTING-AND-ACCURACY.md` — edge + model validation.
- `09-PROGRESS-TRACKER.md` — research milestone + next development phase.
