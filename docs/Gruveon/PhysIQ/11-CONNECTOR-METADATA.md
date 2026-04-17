## PhysIQ — Connector metadata contract (Phase 4.5)

This guide is for **integrators** normalizing MQTT, REST, OPC‑UA, or robotics‑adjacent feeds into PhysIQ.

### 1. Tag metadata (`sense_asset_tags.metadata_json`)

Standard keys (optional; ignored if absent):

| Key | Example values | Purpose |
|-----|------------------|--------|
| `modality` | `scalar`, `vision_score`, `pointcloud_metric`, `imu_summary` | How the stream should be interpreted in UI and analytics. |
| `edge_tier` | `cloud`, `gateway`, `device_mcu` | Where primary processing runs (informational). |
| `uplink_policy` | `raw`, `aggregates`, `events_only` | What is allowed to leave the edge. |
| `source_bridge` | `mqtt`, `opcua`, `rest`, `ros_bridge` | Traceability for support and audits. |

**APIs**

- Batch readings: each row may include `tag_metadata` — merged on create/update of the tag.
- `PATCH /v1/physiq/assets/:assetId/tags/:tagId` with body `{ "metadata_patch": { "edge_tier": "gateway", "modality": "vision_score" } }` — merge semantics; set a key to `null` to remove.

Asset detail responses include `physiq_meta` on each tag (same keys only).

### 2. Reading payloads (`sense_asset_readings.raw_json`)

Use for **multimodal‑lite** references (not full video in the OLTP DB):

| Key | Purpose |
|-----|--------|
| `blob_uri` | HTTPS/S3 URI to an artefact (frame, thumbnail, point‑cloud summary file). |
| `origin` | `edge` or `cloud` — who produced the row. |
| `modality` | Optional override per sample. |

Example batch row:

```json
{
  "asset_external_id": "line-3-cam",
  "tag_key": "ng_rate_hourly",
  "ts": "2026-04-03T12:00:00.000Z",
  "value": 0.02,
  "raw_json": {
    "blob_uri": "https://storage.example/metrics/summary-20260403-12.json",
    "origin": "edge",
    "modality": "vision_score"
  },
  "tag_metadata": {
    "modality": "vision_score",
    "edge_tier": "gateway",
    "source_bridge": "mqtt"
  }
}
```

### 3. Anomaly details (`sense_asset_anomalies.details_json`)

Cloud detector (`zscore_v1`) sets:

- `origin`: `cloud`
- `detector`: `zscore_v1`

If an open anomaly was **first** raised with `origin: edge`, cloud rescoring **updates** the same row and adds `cloud_rescore: { z, severity, at }` while keeping `origin: edge` for audit.

### 4. Sites list filter

`GET /v1/physiq/sites?industry=manufacturing` — supports **control‑tower** views by industry segment.

### 5. Related documents

- `03-TECHNICAL-ARCHITECTURE.md` — data model.
- `10-REFERENCE-RESEARCH-AND-PATTERNS.md` — edge tiers and ROS‑style bridges.
- `12-EDGE-RUNTIME-REFERENCE.md` — gateway deployment and `physiq:edge-smoke`.
