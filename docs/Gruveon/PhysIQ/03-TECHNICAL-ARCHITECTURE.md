## Gruveon PhysIQ — Technical Architecture

### 1. Conceptual architecture (aligned with AWS Physical AI)

We adopt a simplified version of the AWS Physical AI loop:

1. **Connect & digitize**: ingest sensor and OT data from factories / buildings / fleets into Gruveon (Sense).
2. **Store & structure**: model assets, tags, sites, and link them to existing Sense entities.
3. **Segment & understand**: build derived features, anomaly scores, and aggregates.
4. **Simulate, train & optimize**: train predictive models and validate with historical data.
5. **Deploy & manage**: deploy models and scoring services into the Gruveon backend.
6. **Edge inference & operations** (future): optional edge agents for low‑latency scenarios.

This sits **alongside** existing Gruveon services:

- **Sense**: schema, ER graph, vector index.
- **Pulse**: signals and email/chat ingestion.
- **Orbit**: workflow engine and actions.

---

### 2. Data model extensions

New core tables in the Sense domain (SQLite/Postgres via `sense_*` tables):

- `sense_sites`
  - `id`, `name`, `industry`, `time_zone`, `location`, `metadata_json`.
- `sense_lines`
  - `id`, `site_id`, `name`, `type`, `metadata_json`.
- `sense_assets`
  - `id`, `line_id`, `site_id`, `name`, `asset_type`, `criticality`, `manufacturer`, `model`, `metadata_json`.
- `sense_asset_tags`
  - `id`, `asset_id`, `tag_key`, `display_name`, `unit`, `data_type`, `source_type`, `source_path`, `metadata_json`.
  - **Recommended `metadata_json` keys** (for robotics / edge / multimodal flexibility):
    - `modality`: `scalar` | `vision_score` | `pointcloud_metric` | `imu_summary` | `other`
    - `edge_tier`: `cloud` | `gateway` | `device_mcu` (informative; not enforced in V1)
    - `uplink_policy`: `raw` | `aggregates` | `events_only`
    - `source_bridge`: e.g., `mqtt`, `opcua`, `ros_bridge`, `rest` (for ops traceability)
- `sense_asset_readings`
  - `id`, `asset_id`, `tag_id`, `ts`, `value`, `raw_json`.
- `sense_asset_predictions`
  - `id`, `asset_id`, `ts`, `model_name`, `health_score`, `failure_risk_bucket`, `features_json`, `explanation_json`.
- `sense_asset_anomalies`
  - `id`, `asset_id`, `line_id`, `site_id`, `ts_start`, `ts_end`, `severity`, `score`, `anomaly_type`, `details_json`, `status`.

Linking to existing entities:

- Add `site_id`, `asset_id` / `line_id` foreign keys where appropriate in:
  - `sense_tables` / `sense_projects` (for data sources),
  - `pulse_projects` (optional mapping: site ↔ customer/project),
  - `orbit_workflows` or new linking table for actions associated with assets.

---

### 3. Ingestion & feature pipeline

#### 3.1 Ingestion sources (Phase 1)

- **Batch ingestion** (Phase 1):
  - CSV/Parquet uploads through Sense connector UI:
    - `asset_readings` with columns: `asset_external_id`, `tag_key`, `ts`, `value`.
  - APIs from external systems (e.g., time‑series DB) via backend jobs.

#### 3.2 Normalisation & mapping

- Mapping job:
  - Resolve `asset_external_id` to `sense_assets.id`.
  - Resolve `tag_key` to `sense_asset_tags.id`.
  - Normalize timestamps to UTC, maintain site time zone separately.

#### 3.3 Feature computation

Implement as backend jobs or workers in API app:

- Rolling features:
  - Window sizes: 5 min, 30 min, 2h, 24h.
  - Features: mean, stddev, min, max, trend, delta vs. baseline.
- Cross‑sensor features:
  - Correlations between key tags on same asset / line.
- Aggregation tables / materialized views:
  - `asset_feature_snapshots` and `line_feature_snapshots`.

---

### 4. Predictive models & anomaly detection

We start with **template models**:

- **Unsupervised anomaly detection** per tag and multi‑tag:
  - Techniques: z‑score thresholds, EWMA, isolation forests / autoencoders (chosen later).
  - Output: anomaly scores, thresholds per context.
- **Supervised health/failure models** when we have labelled events:
  - E.g., binary classification “failure in next 7 days”.
  - Models trained offline (Python) and exported as:
    - ONNX models or Python functions wrapped in a service.

Model hosting options:

- Short‑term:
  - Run models **in‑process** in the Node/TS API via simple numeric code where possible.
  - For heavy models, call a **Python microservice** (similar to current AI services).
- Long‑term:
  - Introduce a dedicated **Model Service** with versioning and monitoring.

---

### 5. Services & endpoints

New API surface in `apps/api/src/routes/sense.ts` or a dedicated `physiq.ts`:

- `GET /physiq/sites`
- `GET /physiq/sites/:id`
- `GET /physiq/assets/:id`
- `GET /physiq/assets/:id/anomalies`
- `GET /physiq/assets/:id/predictions`
- `POST /physiq/agent/chat`
  - Similar pattern to Sense chat, but:
    - Restricts to physical/operations schema.
    - May call dedicated AI route in Python: `/physiq/chat`.

Backend chat flow:

1. Parse question, determine **query type** (`metric_lookup`, `trend`, `comparison`, `root_cause`).
2. Plan structured queries:
   - Build SQL/feature queries using templates; avoid arbitrary free‑form SQL from LLM.
3. Execute queries against Sense + PhysIQ tables.
4. Call LLM to **summarise & explain** with numeric grounding.

This mirrors the “structured agentic pattern” recommended in AWS Physical AI blogs.

For **Cosmos integration**, see `08-COSMOS-INTEGRATION.md` for the read‑optimised `/physiq/cosmos/*` endpoints Cosmos will use for 3D state.

---

### 6. Integration with Pulse & Orbit

#### 6.1 Pulse

- Map site/asset to Pulse projects / accounts.
- Expose a back‑linked view:
  - From asset timeline, show relevant Pulse escalations.
  - From Pulse project, show key asset/line metrics for the associated site.

#### 6.2 Orbit

- Provide Orbit **triggers**:
  - On anomaly creation.
  - On health score thresholds crossing.
- Provide Orbit **actions**:
  - “Open maintenance ticket for asset X”.
  - “Notify on‑call engineer for site Y”.
  - “Update CMMS / external system via connector”.

Use Orbit’s existing workflow engine and templates; PhysIQ just publishes events and exposes actions.

---

### 7. Edge vs cloud (future)

Initial phases run fully in **cloud / Gruveon backend**, with OT data arriving via secure connectors or batch uploads.

For future **Physical AI at the edge** (inspired by AWS and vendors like YUAN for edge AI hardware):

- Deploy lightweight agents near machines:
  - Perform basic feature calculation and anomaly screening locally.
  - Send only summary events and compressed metrics to Gruveon.
- Use Gruveon as:
  - Central intelligence hub and orchestrator.
  - Cross‑site and cross‑domain reasoning layer.

This would follow AWS Physical AI guidance: training loop in cloud, autonomy loop at edge.

**Research‑aligned edge tiers** (see `10-REFERENCE-RESEARCH-AND-PATTERNS.md`):

- **Gateway / GPU SBC class** (e.g., Jetson‑style deployments in robotics literature): run richer preprocessing, buffering, optional ROS‑adjacent bridges; uplink selected features and alarms.
- **MCU / TinyML class:** highly constrained devices; uplink compact scores or class labels; cloud recomputes for audit when needed (similar to embedded medical triage patterns).

**Idempotency:** edge‑originated anomalies should be tagged with `origin: edge` in `details_json` so cloud scoring can reconcile or supersede without duplicate alerts.

---

### 7.1 Multimodal and high‑bandwidth signals (planned)

Scalar readings are the default. For perception‑heavy domains (mobility R&D, vision inspection, LiDAR‑derived metrics):

- Store **summaries** as ordinary readings or JSON in `raw_json` (e.g., bounding‑box counts, lane‑occupancy scores).
- Store **blobs** outside SQLite (S3 / blob store) with **URI + checksum** in `metadata_json` or `raw_json`.

PhysIQ **does not** replace AV stacks or ROS perception nodes; it **aggregates outcomes** they publish.

---

### 8. Security & governance

- Reuse Gruveon auth (JWT) and RBAC patterns.
- Asset/sensor data scoping to organisations / tenants.
- Logging and audit:
  - Record model versions that produced each prediction.
  - Record agent questions and underlying queries (for debugging and compliance).

