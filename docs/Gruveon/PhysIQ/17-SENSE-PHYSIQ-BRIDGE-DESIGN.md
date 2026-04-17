# Phase 1 + 2 — Sense → PhysIQ Bridge & Project Readiness

> **Status:** ✅ Implemented 2026-04-13
> **Phase:** 1 + 2 of the [roadmap](./16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md)
> **Audience:** Anyone who has data in Sense (CSV, connector sync) and wants to see it as live readings in PhysIQ.

---

## What this phase delivered

Before this phase, the only way to get data into PhysIQ was:
1. Click a demo button (synthetic data), or
2. Call `/v1/physiq/readings/batch` via a script.

After this phase:
- **Any Sense table with a timestamp + numeric column can become PhysIQ readings.**
- A **readiness checklist** tells you exactly what's missing for a project to be PhysIQ-usable.
- **Column-mapping and bridge creation work from the UI.**
- **Demo seed buttons now respect the Sense project dropdown** (previously wrote to the most-recent project regardless of selection).

---

## Architecture

```
┌────────────────────────────┐          ┌──────────────────────────┐
│      SENSE PROJECT         │          │      PHYSIQ PROJECT      │
│                            │          │   (same sense_project)   │
│  sense_tables              │          │                          │
│    ↳ sense_columns         │          │  sense_sites             │
│    ↳ sense_records (JSON)  │          │    ↳ sense_assets        │
│                            │          │       ↳ sense_asset_tags │
│  CSV / connector sync      │          │       ↳ sense_asset_     │
│  writes rows here          │          │         readings         │
│                            │          │                          │
└────────┬───────────────────┘          └───────────▲──────────────┘
         │                                          │
         │    physiq_sense_bridges                  │
         │    (mapping: ts_col, value_col,          │
         └────▶asset_id_col, tag_key, unit)────────▶┘
              (sync service parses sense_records
               and writes normalised readings)
```

**Key files added / modified:**

| File | Role |
|---|---|
| `apps/api/src/routes/physiq.ts` | Added `resolveProjectForUser()` helper; added 6 bridge endpoints + readiness endpoint; fixed 4 demo seeders to respect `body.project_id` |
| `apps/api/src/services/physiq/sense-bridge.ts` | New — bridge mapping types + `syncBridge()` implementation |
| `apps/api/src/services/physiq/readiness.ts` | New — per-project readiness scoring + column-mapping auto-suggest + industry classifier |
| `apps/web/src/components/physiq/ReadinessPanel.tsx` | New — UI card: readiness steps, candidate tables, bridge list, create-bridge form |
| `apps/web/src/app/(app)/physiq/page.tsx` | Mounted `<PhysIqReadinessPanel />` below the industry-pack config card |

---

## API reference

All endpoints require `Authorization: Bearer <token>` (via existing `authMiddleware`) and enforce per-user ownership of the project.

### Readiness

```
GET /v1/physiq/projects/:projectId/readiness
```

Returns a snapshot of whether the project is PhysIQ-ready and why.

**Response (abridged):**
```json
{
  "project_id": "60721deb-...",
  "ready": false,
  "current_pack_id": "manufacturing",
  "industry_suggestion": {
    "pack_id": "healthcare",
    "label": "Healthcare & Labs",
    "confidence": 0.5,
    "reason": "matched tokens: freezer, chiller"
  },
  "steps": [
    { "step": "sense_project_exists", "status": "done" },
    { "step": "has_tables_with_timeseries_shape", "status": "done",
      "detail": "1 of 1 tables look time-series-shaped" },
    { "step": "industry_selected", "status": "done", "detail": "current: Manufacturing" },
    { "step": "at_least_one_bridge_active", "status": "pending", "detail": "0 active bridge(s)" },
    { "step": "first_sync_completed", "status": "pending", "detail": "0 readings ingested" },
    { "step": "readings_threshold_met", "status": "pending",
      "detail": "need ≥20 readings per tag for feature-aggregate scoring" }
  ],
  "tables": [
    {
      "table_id": "326e11c0-...",
      "table_name": "sensors",
      "row_count": 12,
      "score": 0.95,
      "candidate_mapping": {
        "asset_id_col": "device_id",
        "ts_col": "recorded_at",
        "value_col": "temperature_c",
        "unit": "°C"
      },
      "columns": [
        { "name": "device_id", "data_type": "string", "completeness_pct": 1.0 },
        { "name": "recorded_at", "data_type": "date", "completeness_pct": 1.0 },
        { "name": "temperature_c", "data_type": "number", "completeness_pct": 1.0 },
        { "name": "humidity_pct", "data_type": "number", "completeness_pct": 1.0 }
      ]
    }
  ],
  "active_bridges": 0,
  "sites_count": 0,
  "readings_count": 0
}
```

**Scoring logic (for each table):**

| Component | Weight | Rule |
|---|---|---|
| `ts_col` found | 0.4 | Column name matches `/ts\|time\|timestamp\|recorded_at\|observed_at\|event_time\|created_at\|updated_at\|date/` OR `data_type = 'date'` |
| `value_col` found | 0.4 | `data_type = 'number'` AND name matches `/temp\|pressure\|vibration\|flow\|power\|voltage\|current\|rpm\|humidity\|throughput\|level\|speed\|co2\|spo2\|reading\|measurement\|value/` |
| `asset_id_col` found | 0.15 | Name matches `/asset_id\|device_id\|machine_id\|sensor_id\|tag_id\|equipment_id\|unit_id\|meter_id\|station_id/` |
| `row_count ≥ 20` | 0.05 | Enough history for feature-aggregate scoring |

**Industry classifier** matches column + table name tokens against 5 bag-of-words per pack (manufacturing, logistics, buildings, healthcare, energy). Requires ≥2 hits to surface a suggestion; surfaces the highest-hitting pack.

### Bridges

```
GET    /v1/physiq/projects/:projectId/bridges       List bridges for this project
POST   /v1/physiq/projects/:projectId/bridges       Create a bridge
PATCH  /v1/physiq/bridges/:bridgeId                 Update mapping/asset/status
DELETE /v1/physiq/bridges/:bridgeId                 Delete a bridge (readings stay)
POST   /v1/physiq/bridges/:bridgeId/sync            Trigger on-demand sync
```

**Create-bridge body:**
```json
{
  "sense_table_id": "<sense_tables.id>",
  "site_id": "<sense_sites.id>",
  "asset_id": null,
  "mapping": {
    "asset_id_col": "device_id",
    "ts_col": "recorded_at",
    "value_col": "temperature_c",
    "tag_key": "temperature",
    "unit": "°C",
    "ts_format": "iso"
  }
}
```

- If `asset_id` is set, every row feeds that single asset.
- If `asset_id` is null AND `mapping.asset_id_col` is set, each row's asset is resolved by matching `sense_records.data[asset_id_col]` against `sense_assets.external_id` in the same site.
- `tag_key` can be a literal string (all rows feed one tag) or `{ "from_col": "sensor_name" }` (one Sense table feeds many tags).
- `ts_format`: `"iso"` (default), `"epoch_ms"`, or `"epoch_s"`.

**Sync response:**
```json
{
  "ok": true,
  "bridge_id": "26384c0a-...",
  "rows_scanned": 41,
  "readings_written": 41,
  "rows_skipped_invalid": 0,
  "rows_skipped_no_asset": 0,
  "last_cursor": "2026-04-13 11:21:43"
}
```

**Idempotence:** reading IDs are deterministic: `br_<bridge[:8]>_<record[:8]>_<tag[:8]>`. Re-syncing the same source row replaces the same reading row (via SQLite `INSERT OR REPLACE`).

**Incremental:** subsequent syncs only process `sense_records` rows with `synced_at > last_synced_cursor`.

---

## How to use from the UI — step-by-step

### Prerequisites

1. Services running:
   - API at `http://localhost:4001` (`cd apps/api && pnpm dev`)
   - Web at `http://localhost:3001` (`cd apps/web && pnpm dev`)
2. Logged in as the primary user (`siddhrajsinh.atodaria@gruve.ai`).
3. At least one Sense project exists (you can create one at `/sense`).

### Step 1 — Upload sensor data to Sense

> 🖥️ **Open:** `http://localhost:3001/sense`
> 🖱️ **Action:** Click **New Project** → name it e.g. "Cold-chain Bridge Test" → **Create**.
> 🖱️ **Action:** Click the project → **Add connector** → **CSV upload**.
> 🖱️ **Action:** Drop a CSV with these three-ish columns:
>   - A timestamp column (ISO or epoch).
>   - A numeric value column (e.g., `temperature_c`).
>   - Optional: an asset identifier column (e.g., `device_id`).
>
> ✅ **Expected:** Sense parses the CSV, shows columns inferred, records appear under a new table named after the file.

Example CSV:

```csv
device_id,recorded_at,temperature_c,humidity_pct
freezer-01,2026-04-08T10:00:00Z,-18.2,62
freezer-01,2026-04-08T10:01:00Z,-18.1,62
freezer-01,2026-04-08T10:02:00Z,-18.3,63
...
freezer-01,2026-04-08T10:20:00Z,-5.5,85
```

> **Tip:** For anomaly detection to run, you need ≥8 readings per tag (z-score needs a baseline). Aim for ≥20 per asset to unlock the feature-aggregate health model.

### Step 2 — Open PhysIQ, select the project

> 🖥️ **Open:** `http://localhost:3001/physiq`
> 🖱️ **Action:** In the top **Sense project** dropdown (under the header), select your "Cold-chain Bridge Test" project.
>
> ✅ **Expected:** A new **"Sense → PhysIQ Setup"** card appears below the industry-pack picker. You'll see:
>
> - **Readiness** column on the left with 6 check-list items.
> - **Candidate tables** column on the right listing your Sense tables with a score (0–1) and colour-coded badge.
> - A suggested industry pack at the bottom of the right column (if ≥2 token matches hit).

### Step 3 — Create a PhysIQ site + assets

Before creating a bridge, you need a PhysIQ site and at least one asset whose `external_id` matches the `asset_id_col` values in your CSV (if you're using per-row asset resolution).

You can do this from the existing PhysIQ control tower or via API. For API:

```bash
TOKEN="your-jwt"
PID="your-project-uuid"

# Create site
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/physiq/sites/batch \
  -d "{\"project_id\":\"$PID\",\"sites\":[{
    \"id\":\"site-cold-dc\",\"name\":\"Cold-chain DC\",
    \"industry\":\"healthcare\",\"location\":\"Mumbai\"
  }]}"

# Create assets whose external_id matches CSV device_id values
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/physiq/assets/batch \
  -d '{"site_id":"site-cold-dc","assets":[
    {"id":"asset-fr-01","external_id":"freezer-01","name":"Freezer 01",
     "asset_type":"freezer","criticality":"critical"}
  ]}'
```

### Step 4 — Create the bridge (from the UI)

> 🖥️ **On the /physiq page:** click **+ New bridge** in the "Sense → PhysIQ Setup" card.
> ✅ **Form opens** with these inputs (prefilled where possible):
>
> | Field | What to set |
> |---|---|
> | **Sense table** | Pick your uploaded CSV's table |
> | **PhysIQ site** | Pick "Cold-chain DC" |
> | **asset_id_col** | (prefilled) `device_id` — column whose value matches each asset's `external_id` |
> | **ts_col** | (prefilled) `recorded_at` |
> | **value_col** | (prefilled) `temperature_c` |
> | **tag_key** | (prefilled) `temperature` — becomes the PhysIQ tag name |
> | **unit** | (prefilled) `°C` |
> | **ts_format** | `ISO string` (for `2026-04-08T10:00:00Z`), or epoch if your column is a number |
>
> 🖱️ **Action:** Click **Create bridge**.
> ✅ **Expected:** Form closes. A new bridge row appears in the Bridges list showing `sensors → Cold-chain DC`, status `active`, 0 readings ingested.

### Step 5 — Sync

> 🖱️ **Action:** Click **Sync now** on the bridge row.
> ✅ **Expected within 1-3 seconds:** status message below the list reads:
> *"Sync complete: 12 reading(s) written, 0 invalid row(s) skipped, 0 unmatched asset(s)."*
> The **"First sync completed"** step in the Readiness column flips to done.
> The **control tower below** now shows a row for "Cold-chain DC" with the correct reading count.

### Step 6 — Run anomaly detection + health scoring

Either:

**From the UI** — click into the site (Control tower → "Cold-chain DC") → click into Freezer 01 → click **Run anomaly detection** button.

**From the API:**
```bash
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/physiq/assets/asset-fr-01/detect-anomalies -d '{}'

curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/physiq/assets/asset-fr-01/score-health -d '{}'
```

> ✅ **Expected:** If your CSV has a genuine outlier (like the `-5.5` spike), detection returns `{"anomalies_created": 1}` and health scoring returns a low score in the `critical` bucket.

### Step 7 — Re-upload CSV with more data and resync (incremental)

Upload another CSV file to **a different Sense table** (Sense's CSV upload creates a new table per upload). To continue feeding the same PhysIQ site with more data, either:

- **Create a second bridge** pointing to the new table (multiple bridges can feed the same site), or
- **Switch to a connector that syncs into an existing table** (Keka, HTTP, Postgres — these create one table and append rows on each sync; the bridge picks up new rows incrementally via `last_synced_cursor`).

Clicking **Sync now** on an existing bridge is idempotent — re-syncing returns `readings_written: 0` if no new rows arrived.

---

## End-to-end test evidence (from implementation)

Run on 2026-04-13:

```
Step  | Action                              | Result
------+-------------------------------------+--------------------------
  1   | Create Sense project                | id = 60721deb-...
  2   | Create CSV connector                | id = 6f88c2d3-...
  3   | Upload sensors-big.csv (41 rows)    | ok=true, records=41, table_id=d3e4aa02-...
  4   | GET /readiness                      | 1 table, score=0.95, 
      |                                     | mapping auto-detected:
      |                                     | asset_id_col=device_id,
      |                                     | ts_col=recorded_at,
      |                                     | value_col=temperature_c,
      |                                     | unit=°C
  5   | Create PhysIQ site + 2 assets       | site-e2e-cold, asset-e2e-fr-01, 
      |                                     | asset-e2e-fr-02 (ext_ids = 
      |                                     | freezer-01, freezer-02)
  6   | POST /projects/:id/bridges          | bridge_id = 26384c0a-...
  7   | POST /bridges/:id/sync              | rows_scanned=41, 
      |                                     | readings_written=41
  8   | POST /bridges/:id/sync (2nd call)   | rows_scanned=0, 
      |                                     | readings_written=0 (idempotent ✓)
  9   | POST /assets/asset-e2e-fr-01/       | scanned_tags=1, 
      |      detect-anomalies               | anomalies_created=1, 
      |                                     | severity=critical, z=11.391
 10   | POST /assets/asset-e2e-fr-01/       | heuristic_v1=67.1 (medium),
      |      score-health                   | feature_aggregate_v1=24.3 (critical)
 11   | GET /assets/asset-e2e-fr-01         | 1 tag (temperature), 27 readings,
      |                                     | 1 open anomaly, dual predictions
```

---

## Validation rules enforced

| Rule | Where enforced |
|---|---|
| Bridge project must be owned by the caller | `POST /projects/:projectId/bridges` joins `sense_projects.user_id = ?` |
| `sense_table_id` must belong to the same project | Explicit check in route handler |
| `site_id` must belong to the same project | Explicit check in route handler |
| `asset_id` (if set) must belong to the site | Explicit check in route handler |
| Mapping JSON must parse & contain ts_col, value_col, tag_key | `parseMapping()` called on POST and PATCH |
| Sync cannot run on a paused bridge | `syncBridge()` throws if `status !== 'active'` |
| Row skipped (not failed) on invalid ts or value | Counted into `rows_skipped_invalid` |
| Row skipped if asset_id_col value doesn't match any asset | Counted into `rows_skipped_no_asset` |

---

## What this phase explicitly does NOT do

Consistent with the roadmap phasing:

- **No wizard.** The current UI is a single-card form; Phase 3 will chain it into a 7-step onboarding flow.
- **No background sync scheduler.** Sync is on-demand only. Adding BullMQ-scheduled sync is a stretch for Phase 1 (pattern already exists in `apps/api/src/services/pulse/queue.ts`); tracked as a follow-up.
- **No data validation on bridge creation.** The readiness endpoint is *advisory* — a user can create a bridge against any Sense table even if the score is 0.1.
- **No auto-sync on CSV upload.** The Sense CSV upload endpoint doesn't know about bridges; the user must click Sync manually or call the endpoint.
- **No row-level errors persisted.** Only a single `last_error` column on the bridge records per-sync failures. Per-row skipped reasons are returned in the sync response but not stored.

Phases 3 (wizard) and the BullMQ scheduler will address these.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `readings_written: 0` on first sync | `asset_id_col` values don't match any asset's `external_id` in the site | Check `sense_assets.external_id` values; re-check the column in your CSV that identifies assets |
| `rows_skipped_invalid` is high | `ts_col` values don't parse under the selected `ts_format` | Switch `ts_format` to match your data (ISO vs epoch) |
| Readiness shows 0 tables but CSV was uploaded | CSV upload went to a different project | Confirm the selected **Sense project** in the dropdown matches the project you uploaded the CSV to |
| Demo button writes to wrong project | (Fixed in this phase) Hard-refresh browser; the API now reads `body.project_id` from the dropdown | n/a |
| `scanned_tags: 0` after detect-anomalies | Fewer than 8 readings per tag | Ingest more data (≥20 recommended) |
| Industry suggestion is empty | Token matcher found <2 hits | Normal — manually pick the industry pack |

---

## Next steps in the roadmap

With Phase 1+2 live, the natural next increment is **Phase 3 — onboarding wizard**:

1. Chain readiness + table picker + column mapping + asset auto-creation + first sync + health check into a single guided flow.
2. Persist progress in `sense_projects.config.physiq_setup.step` so users can resume.
3. Empty state on `/physiq` deep-links to the wizard at the right step.

See [16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md Phase 3](./16-PHYSICAL-PREDICTIVE-AI-ROADMAP.md) for the full spec.

**QA:** End-to-end test steps for this feature set are **Scenario 31** in [14-TESTING-SCENARIOS.md](./14-TESTING-SCENARIOS.md). Keep **`pnpm physiq:accuracy`** at 5/5 when extending the wizard.

### Phase 3 MVP — setup wizard (same release train)

- **UI:** `/physiq/setup/:projectId` — seven-step strip; reuses **ReadinessPanel** for bridge + sync; **Setup wizard** button beside the Sense project dropdown on `/physiq`.
- **API:** `GET /v1/physiq/projects/:projectId/setup-state` — `{ steps[], current_step, recommended_step, next_step, blocking_error?, physiq_setup? }`.  
  `PATCH` same path — body `{ manual_step?, completed_at?, clear_manual_step?, last_error?, bridge_ids? }` merges into `sense_projects.config.physiq_setup` (append-only with other config keys).
- **How to test from UI:** [14-TESTING-SCENARIOS.md](./14-TESTING-SCENARIOS.md) **Scenario 32**.
