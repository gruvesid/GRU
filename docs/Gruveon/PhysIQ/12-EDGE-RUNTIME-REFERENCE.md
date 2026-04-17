## PhysIQ — Edge runtime reference (gateway pattern)

Gruveon does **not** ship an on-device OS or ROS distribution. Production integrations use a **thin gateway** (VM, industrial PC, or service on the plant network) that normalizes OT / MQTT / OPC‑UA into PhysIQ.

### What is implemented in the platform

| Path | Purpose |
|------|--------|
| `POST /v1/physiq/bridge/mqtt` · `.../opcua` | Authenticated user session; applies `PHYSIQ_BRIDGE_MQTT` / `PHYSIQ_BRIDGE_OPCUA` defaults (`raw_json.origin`, tag metadata). |
| `POST /v1/external/physiq/readings` | API key (`scope: physiq:ingest`); optional `bridge: "mqtt"` \| `"opcua"` for the same defaults. |
| `applyPhysiqReadingsBatch` | Shared ingest used by both routes. |
| `detectAssetAnomalies` | Cloud z-score; preserves `origin: edge` and adds `cloud_rescore` when rescoring edge-raised rows. |

See **`11-CONNECTOR-METADATA.md`** for `physiq_meta`, `raw_json`, and anomaly `details_json`.

### Recommended gateway deployment

1. Run a small forwarder (Node, Python, or a dedicated MQTT broker rule) on the edge network.
2. Map plant tags to PhysIQ **`asset_external_id`** + **`tag_key`** (must match tags on the asset).
3. POST batches to **`/v1/external/physiq/readings`** with a **service API key** (created in the product for the tenant user), or call the authenticated bridge routes from a trusted operator session.
4. Optionally set **`bridge: "mqtt"`** so rows inherit gateway-oriented defaults without repeating JSON in every row.

### Local verification

From `apps/api`:

```bash
pnpm physiq:edge-smoke
```

This simulates gateway batches via `applyPhysiqReadingsBatch` + `PHYSIQ_BRIDGE_MQTT`, runs anomaly detection, and prints whether `details_json` reflects edge origin. It does not start a real MQTT broker.

### Optional future work (not required for core PhysIQ)

- Packaged container image with a minimal MQTT→HTTP bridge.
- MCU / Zephyr sample that POSTs signed aggregates only (no raw video in OLTP).
