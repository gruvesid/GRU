# PhysIQ — Real-World Implementation Guide (Engineer's Handbook)

> **Last Updated:** 2026-04-13
> **Audience:** Engineers who want to connect real data sources, ingest live sensor data, and see real-time changes in PhysIQ dashboards.
> **OS:** Windows 11 (all commands use PowerShell or Git Bash)

---

## Table of Contents

1. [How It Works — Demo vs Real Data](#how-it-works) · [Sense → PhysIQ bridge](#sense-physiq-bridge)
2. [Terminal Setup — Which Console Runs What](#terminal-setup)
3. [Postman Collection — Import and Run](#postman-collection)
4. [Example 1: CNC Machine — Step by Step from Postman](#example-1-cnc-machine)
5. [Example 2: Cold Chain Warehouse — Live Continuous Script](#example-2-cold-chain-warehouse)
6. [Example 3: CSV Import — Upload a File, See It in PhysIQ](#example-3-csv-import)
7. [Example 4: MQTT Edge Gateway — Node.js Bridge](#example-4-mqtt-edge-gateway)
8. [How Real-Time Display Works](#how-real-time-display-works)
9. [Checklist — Connecting Your Own Data Source](#checklist)
10. [FAQ](#faq)

---

## How It Works — Demo vs Real Data <a id="how-it-works"></a>

**Question: "The demos use pre-defined data. Does PhysIQ understand real data?"**

**Answer: Yes, exactly the same way.** The demo buttons on `/physiq` call the same APIs that your real integration would call. There is no difference between demo data and real data once it reaches PhysIQ.

```
Demo button click             Your real integration
-----------------             ----------------------
                    Both call the SAME APIs:
                    
POST /v1/physiq/sites/batch       ← Register your factory/warehouse
POST /v1/physiq/assets/batch      ← Register your machines/devices
POST /v1/physiq/readings/batch    ← Send sensor readings (every N seconds)
POST /v1/physiq/assets/:id/detect-anomalies  ← Find outliers
POST /v1/physiq/assets/:id/score-health      ← Compute health 0-100

The z-score anomaly detection, dual health scoring, agent answers,
timeline events, and Cosmos 3D views all work identically.
```

### Sense → PhysIQ bridge (recommended for CSV already in Sense) <a id="sense-physiq-bridge"></a>

If your data is already in **Sense** (CSV upload or connector sync into `sense_records`), you do **not** have to push readings with `POST /v1/physiq/readings/batch` by hand.

1. Upload or sync the table in **`/sense`** (same project you use on **`/physiq`**).  
2. On **`/physiq`**, select that project → use the **Sense → PhysIQ Setup** card: **readiness** suggests column mapping → **+ New bridge** → **Sync now**.  
3. Readings land in `sense_asset_readings`; then use the same anomaly and health endpoints as above.

**Full guide:** [17-SENSE-PHYSIQ-BRIDGE-DESIGN.md](./17-SENSE-PHYSIQ-BRIDGE-DESIGN.md) · **E2E test:** [14-TESTING-SCENARIOS.md](./14-TESTING-SCENARIOS.md) **Scenario 31**.

**What you need to do (alternative path):** Write a script or scheduled task that calls the batch APIs with YOUR data. The sections below show that path with copy-paste commands.

---

## Terminal Setup — Which Console Runs What <a id="terminal-setup"></a>

You need **3 terminals** open. Here is exactly what runs in each one.

### Terminal Layout

```
┌──────────────────────────┬──────────────────────────┬──────────────────────────┐
│  TERMINAL 1: API Server  │  TERMINAL 2: Web App     │  TERMINAL 3: Your Script │
│  (must be running first) │  (must be running)       │  (you run commands here) │
│                          │                          │                          │
│  cd apps/api             │  cd apps/web             │  (stays at project root) │
│  pnpm dev                │  pnpm dev                │                          │
│                          │                          │  This is where you:      │
│  Shows:                  │  Shows:                  │  - Run curl commands     │
│  "Server running on      │  "Ready on               │  - Run scripts           │
│   port 4001"             │   localhost:3001"         │  - Run Postman           │
│                          │                          │  - Run live data feeds   │
│  DO NOT CLOSE THIS       │  DO NOT CLOSE THIS       │                          │
└──────────────────────────┴──────────────────────────┴──────────────────────────┘
```

### Step-by-step terminal setup

**Terminal 1 — Open Git Bash or PowerShell:**
```bash
cd "c:\Users\SiddhrajsinhAtodaria\OneDrive - Gruve AI\Desktop\2026\GAI - Cursor"
cd apps/api
pnpm dev
```
Wait until you see `Server running on port 4001`. Leave this terminal open.

**Terminal 2 — Open a NEW Git Bash or PowerShell:**
```bash
cd "c:\Users\SiddhrajsinhAtodaria\OneDrive - Gruve AI\Desktop\2026\GAI - Cursor"
cd apps/web
pnpm dev
```
Wait until you see `Ready on http://localhost:3001`. Leave this terminal open.

**Terminal 3 — Open a NEW Git Bash or PowerShell:**
```bash
cd "c:\Users\SiddhrajsinhAtodaria\OneDrive - Gruve AI\Desktop\2026\GAI - Cursor"
```
This is your **working terminal**. All commands in this document run here.

### Get your auth token (run in Terminal 3)

**Git Bash:**
```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo "TOKEN=$TOKEN"
```

**PowerShell:**
```powershell
$response = Invoke-RestMethod -Uri "http://localhost:4001/api/auth/token" -Method POST -ContentType "application/json" -Body '{"email":"siddhrajsinh.atodaria@gruve.ai"}'
$TOKEN = $response.token
Write-Host "TOKEN=$TOKEN"
```

### Get your project ID (run in Terminal 3)

**Git Bash:**
```bash
PROJECT_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "PROJECT_ID=$PROJECT_ID"
```

**PowerShell:**
```powershell
$projects = Invoke-RestMethod -Uri "http://localhost:4001/v1/sense/projects" -Headers @{Authorization="Bearer $TOKEN"}
$PROJECT_ID = $projects.projects[0].id
Write-Host "PROJECT_ID=$PROJECT_ID"
```

> If `PROJECT_ID` is empty, create a Sense project first: open `http://localhost:3001/sense` → click **New Project** → name it `PhysIQ Real Data` → click **Create**.

---

## Postman Collection — Import and Run <a id="postman-collection"></a>

If you prefer Postman over terminal commands, save the JSON below as `PhysIQ-Real-Examples.postman_collection.json` and import it into Postman.

> **How to import:** Open Postman → click **Import** (top-left) → drag the JSON file → click **Import**.
> **How to set variables:** After import, click the collection name → **Variables** tab → set `token` and `project_id` values.

```json
{
  "info": {
    "name": "PhysIQ — Real Examples",
    "description": "Complete API collection for PhysIQ real-world implementation. Set the 'token' and 'project_id' variables before running.",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "variable": [
    { "key": "base_url", "value": "http://localhost:4001" },
    { "key": "token", "value": "PASTE_YOUR_TOKEN_HERE" },
    { "key": "project_id", "value": "PASTE_YOUR_PROJECT_ID_HERE" }
  ],
  "item": [
    {
      "name": "0. Setup",
      "item": [
        {
          "name": "0a. Get Auth Token",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/api/auth/token",
            "header": [{ "key": "Content-Type", "value": "application/json" }],
            "body": { "mode": "raw", "raw": "{\"email\":\"siddhrajsinh.atodaria@gruve.ai\"}" }
          }
        },
        {
          "name": "0b. List Sense Projects",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/sense/projects",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "0c. PhysIQ Health Check",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/health",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "0d. PhysIQ Framework Status",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/framework",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    },
    {
      "name": "1. Create Site",
      "item": [
        {
          "name": "1a. Create Factory Site",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/sites/batch",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"project_id\": \"{{project_id}}\",\n  \"sites\": [\n    {\n      \"id\": \"site-real-factory\",\n      \"name\": \"Precision Parts Factory\",\n      \"industry\": \"manufacturing\",\n      \"location\": \"Pune, India\",\n      \"time_zone\": \"Asia/Kolkata\"\n    }\n  ]\n}"
            }
          }
        },
        {
          "name": "1b. Verify Site on List",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/sites",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    },
    {
      "name": "2. Create Assets",
      "item": [
        {
          "name": "2a. Create CNC Machine",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/assets/batch",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"site_id\": \"site-real-factory\",\n  \"assets\": [\n    {\n      \"id\": \"asset-cnc-01\",\n      \"external_id\": \"asset-cnc-01\",\n      \"name\": \"CNC Mill #1\",\n      \"asset_type\": \"cnc_mill\",\n      \"criticality\": \"high\",\n      \"manufacturer\": \"DMG MORI\",\n      \"model\": \"NHX 5000\"\n    },\n    {\n      \"id\": \"asset-lathe-01\",\n      \"external_id\": \"asset-lathe-01\",\n      \"name\": \"Lathe #1\",\n      \"asset_type\": \"lathe\",\n      \"criticality\": \"medium\"\n    }\n  ]\n}"
            }
          }
        },
        {
          "name": "2b. Verify Site Detail with Assets",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/sites/site-real-factory",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    },
    {
      "name": "3. Send Readings (Normal)",
      "item": [
        {
          "name": "3a. Batch — 6 Normal Readings",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/readings/batch",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"site_id\": \"site-real-factory\",\n  \"readings\": [\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:00:00Z\",\"value\":47.2,\"tag_metadata\":{\"unit\":\"C\",\"display_name\":\"Spindle Temperature\",\"data_type\":\"float\"}},\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:01:00Z\",\"value\":47.5},\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:02:00Z\",\"value\":47.1},\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:03:00Z\",\"value\":47.8},\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:04:00Z\",\"value\":47.0},\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:05:00Z\",\"value\":47.3}\n  ]\n}"
            }
          }
        },
        {
          "name": "3b. Verify Asset Has Tags + Readings",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/assets/asset-cnc-01",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "3c. Verify Reading Charts Data",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/assets/asset-cnc-01/readings?limit=40",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    },
    {
      "name": "4. Send Anomaly Spike",
      "item": [
        {
          "name": "4a. Inject Spike Reading (68°C!)",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/readings/batch",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"site_id\": \"site-real-factory\",\n  \"readings\": [\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"spindle_temp\",\"ts\":\"2026-04-08T10:06:00Z\",\"value\":68.5}\n  ]\n}"
            }
          }
        }
      ]
    },
    {
      "name": "5. Detect Anomalies",
      "item": [
        {
          "name": "5a. Run Anomaly Detection",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/assets/asset-cnc-01/detect-anomalies",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": { "mode": "raw", "raw": "{}" }
          }
        },
        {
          "name": "5b. Score Health",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/assets/asset-cnc-01/score-health",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": { "mode": "raw", "raw": "{}" }
          }
        },
        {
          "name": "5c. Verify Anomalies + Health on Asset",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/assets/asset-cnc-01",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    },
    {
      "name": "6. Agent Questions",
      "item": [
        {
          "name": "6a. How many open anomalies? (global)",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/agent/chat",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": { "mode": "raw", "raw": "{\"question\":\"How many open anomalies?\"}" }
          }
        },
        {
          "name": "6b. Show top risky assets (site-scoped)",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/agent/chat",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": { "mode": "raw", "raw": "{\"question\":\"Show top risky assets\",\"site_id\":\"site-real-factory\"}" }
          }
        },
        {
          "name": "6c. What is average health?",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/agent/chat",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": { "mode": "raw", "raw": "{\"question\":\"What is average health?\",\"site_id\":\"site-real-factory\"}" }
          }
        }
      ]
    },
    {
      "name": "7. MQTT Bridge (Edge Data)",
      "item": [
        {
          "name": "7a. Send via MQTT Bridge",
          "request": {
            "method": "POST",
            "url": "{{base_url}}/v1/physiq/bridge/mqtt",
            "header": [
              { "key": "Authorization", "value": "Bearer {{token}}" },
              { "key": "Content-Type", "value": "application/json" }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"site_id\": \"site-real-factory\",\n  \"messages\": [\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"vibration\",\"ts\":\"2026-04-08T10:06:00Z\",\"value\":2.8},\n    {\"asset_external_id\":\"asset-cnc-01\",\"tag_key\":\"vibration\",\"ts\":\"2026-04-08T10:07:00Z\",\"value\":3.1}\n  ]\n}"
            }
          }
        }
      ]
    },
    {
      "name": "8. Cosmos 3D",
      "item": [
        {
          "name": "8a. Get Industries",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/cosmos/industries",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "8b. Get Planets",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/cosmos/planets",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "8c. Get Site Layout (3D)",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/cosmos/sites/site-real-factory/layout",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        },
        {
          "name": "8d. Get Site Live State",
          "request": {
            "method": "GET",
            "url": "{{base_url}}/v1/physiq/cosmos/sites/site-real-factory/state",
            "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }]
          }
        }
      ]
    }
  ]
}
```

### How to use the Postman collection

1. **Import:** Open Postman → Import → paste or drag the JSON above
2. **Set variables:** Click collection name → Variables tab → paste your `token` and `project_id`
3. **Run in order:** Expand each folder (0 → 1 → 2 → 3 → 4 → 5 → 6) and click **Send** on each request
4. **After each step:** Open the browser at `http://localhost:3001/physiq` and click **Refresh** to see changes

---

## Example 1: CNC Machine — Step by Step from Postman <a id="example-1-cnc-machine"></a>

**What you will build:** One factory with one CNC machine. You send 6 normal temperature readings, then inject a spike. PhysIQ detects the anomaly and drops the health score.

**Where to run:** Postman (or Terminal 3 with curl — both options shown below).

**What to look at:** Browser at `http://localhost:3001/physiq`

### Step 1 — Create the factory (Postman: folder "1. Create Site" → "1a")

**Postman:** Click **Send** on `1a. Create Factory Site`

**Or Terminal 3 (Git Bash):**
```bash
curl -s -X POST "http://localhost:4001/v1/physiq/sites/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"project_id\": \"$PROJECT_ID\",
    \"sites\": [{
      \"id\": \"site-real-factory\",
      \"name\": \"Precision Parts Factory\",
      \"industry\": \"manufacturing\",
      \"location\": \"Pune, India\"
    }]
  }"
```

**Expected response:** `{"ok": true}`

**Check the UI now:**
> 1. Open browser: `http://localhost:3001/physiq`
> 2. Click **Refresh** button (top-right)
> 3. You should see "Precision Parts Factory" in the control tower table
> 4. Health score shows `—` (no data yet), Anomalies shows `0`

### Step 2 — Create the machine (Postman: "2a")

**Postman:** Click **Send** on `2a. Create CNC Machine`

**Or Terminal 3:**
```bash
curl -s -X POST "http://localhost:4001/v1/physiq/assets/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-real-factory",
    "assets": [
      {
        "id": "asset-cnc-01",
        "external_id": "asset-cnc-01",
        "name": "CNC Mill #1",
        "asset_type": "cnc_mill",
        "criticality": "high",
        "manufacturer": "DMG MORI",
        "model": "NHX 5000"
      }
    ]
  }'
```

**Expected response:** `{"ok": true}`

**Check the UI now:**
> 1. In the control tower, click **Precision Parts Factory**
> 2. Site detail shows: Assets: 1, Tags: 0, Readings: 0
> 3. You see "CNC Mill #1" card with `health: —`

### Step 3 — Send 6 normal temperature readings (Postman: "3a")

**Postman:** Click **Send** on `3a. Batch — 6 Normal Readings`

**Or Terminal 3:**
```bash
curl -s -X POST "http://localhost:4001/v1/physiq/readings/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-real-factory",
    "readings": [
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:00:00Z","value":47.2,"tag_metadata":{"unit":"C","display_name":"Spindle Temperature","data_type":"float"}},
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:01:00Z","value":47.5},
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:02:00Z","value":47.1},
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:03:00Z","value":47.8},
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:04:00Z","value":47.0},
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:05:00Z","value":47.3}
    ]
  }'
```

**Expected response:** `{"ok": true, "written": 6}`

**What happened behind the scenes:**
- PhysIQ saw `tag_key: "spindle_temp"` for the first time → auto-created the tag with `unit: C`, `display_name: Spindle Temperature`
- 6 readings stored in `sense_asset_readings`

**Check the UI now:**
> 1. Reload the site detail page (navigate away and back, or press F5)
> 2. Stats now show: Tags: 1, Readings: 6
> 3. Click **CNC Mill #1** → asset detail page
> 4. "Latest tag values" section shows: **Spindle Temperature** = 47.3 C
> 5. "Recent trend" chart shows a flat line around 47°C (all normal)
> 6. "Anomalies" section is empty (nothing unusual)

### Step 4 — Inject a temperature spike! (Postman: "4a")

**Postman:** Click **Send** on `4a. Inject Spike Reading (68°C!)`

**Or Terminal 3:**
```bash
curl -s -X POST "http://localhost:4001/v1/physiq/readings/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-real-factory",
    "readings": [
      {"asset_external_id":"asset-cnc-01","tag_key":"spindle_temp","ts":"2026-04-08T10:06:00Z","value":68.5}
    ]
  }'
```

**Expected response:** `{"ok": true, "written": 1}`

> At this point the spike is stored but PhysIQ hasn't analyzed it yet. You need to trigger detection.

### Step 5 — Detect the anomaly (Postman: "5a" then "5b")

**Postman:** Click **Send** on `5a. Run Anomaly Detection`

**Or Terminal 3:**
```bash
curl -s -X POST "http://localhost:4001/v1/physiq/assets/asset-cnc-01/detect-anomalies" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Expected response:**
```json
{
  "ok": true,
  "scanned_tags": 1,
  "anomalies_created": 1
}
```

Now score the health:

**Postman:** Click **Send** on `5b. Score Health`

**Or Terminal 3:**
```bash
curl -s -X POST "http://localhost:4001/v1/physiq/assets/asset-cnc-01/score-health" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Expected response:**
```json
{
  "ok": true,
  "health_score": 85,
  "risk_bucket": "low",
  "prev_score": null,
  "score_improved": false
}
```

> Health is ~85 because there's 1 open anomaly (penalty -15 for high severity). With more anomalies it would drop further.

**Check the UI now:**
> 1. Reload the asset page (F5)
> 2. **Health Models** section shows heuristic_v1 score ~85
> 3. **Latest tag values** shows 68.5°C (the spike)
> 4. **Recent trend** chart shows a flat line at ~47°C with a sharp spike up to 68.5°C at the end
> 5. **Anomalies** section shows 1 anomaly: `zscore_outlier`, severity: high, status: open
> 6. **Activity and automations** shows "Anomaly detected on CNC Mill #1"
>
> Go back to `/physiq` control tower → click **Refresh**:
> 7. "Precision Parts Factory" now shows health score ~85 and 1 anomaly

### Step 6 — Ask the agent (Postman: "6a", "6b", "6c")

**Postman:** Click **Send** on each request in the "6. Agent Questions" folder.

**Or via the UI:**
> 1. Go to `http://localhost:3001/physiq`
> 2. In the **PhysIQ Agent** panel, select Scope = "Precision Parts Factory"
> 3. Type: `How many open anomalies?` → click **Ask**
> 4. Answer: "There is 1 open anomaly for this site."
> 5. Type: `Show top risky assets` → **Ask**
> 6. Answer: "CNC Mill #1 (health 85, low risk)"

---

## Example 2: Cold Chain Warehouse — Live Continuous Script <a id="example-2-cold-chain-warehouse"></a>

**What you will build:** A cold storage warehouse with 4 freezers. A script sends readings every 10 seconds. One freezer slowly drifts warmer (simulates compressor failure). You watch the health score drop in real-time.

**Where to run:** Terminal 3 (the script runs continuously until you press Ctrl+C)

**What to look at:** Browser at `http://localhost:3001/physiq`, refreshing every 30 seconds

### Step 1 — Create site + assets (Terminal 3)

```bash
# Create warehouse
curl -s -X POST "http://localhost:4001/v1/physiq/sites/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"project_id\": \"$PROJECT_ID\",
    \"sites\": [{
      \"id\": \"site-cold-dc\",
      \"name\": \"Cold Storage DC - Mumbai\",
      \"industry\": \"logistics\",
      \"location\": \"Mumbai, India\"
    }]
  }"

# Create 4 refrigeration units
curl -s -X POST "http://localhost:4001/v1/physiq/assets/batch" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-cold-dc",
    "assets": [
      {"id":"fridge-a","external_id":"fridge-a","name":"Freezer Unit A","asset_type":"freezer","criticality":"critical"},
      {"id":"fridge-b","external_id":"fridge-b","name":"Freezer Unit B (drifting)","asset_type":"freezer","criticality":"critical"},
      {"id":"chiller-c","external_id":"chiller-c","name":"Chiller Unit C","asset_type":"chiller","criticality":"high"},
      {"id":"chiller-d","external_id":"chiller-d","name":"Chiller Unit D","asset_type":"chiller","criticality":"high"}
    ]
  }'
```

**Check the UI:** `/physiq` → Refresh → "Cold Storage DC - Mumbai" appears with 4 assets.

### Step 2 — Save the live data script

Create a file at `apps/api/scripts/cold-chain-live.ts` with this content:

```typescript
/**
 * cold-chain-live.ts — Sends live cold-chain readings every 10 seconds
 * 
 * RUN FROM: Terminal 3 (project root)
 * COMMAND:  npx tsx apps/api/scripts/cold-chain-live.ts
 * STOP:     Press Ctrl+C
 * 
 * WHAT IT DOES:
 *   - Sends temperature + humidity for 4 refrigeration units every 10 seconds
 *   - Freezer B slowly drifts warmer (simulates compressor degradation)
 *   - Every 60 seconds, runs anomaly detection + health scoring on all 4 assets
 *   - You watch the UI at http://localhost:3001/physiq — refresh to see changes
 * 
 * WHAT YOU WILL SEE:
 *   - After ~2 minutes: Freezer B temperature starts rising visibly on chart
 *   - After ~5 minutes: Freezer B triggers anomaly detection (temp drifted > 2 std devs)
 *   - After ~8 minutes: Freezer B health drops to "high risk" (red)
 *   - Other 3 units remain stable and green
 */

const API = 'http://localhost:4001';
const SITE_ID = 'site-cold-dc';

async function getToken(): Promise<string> {
  const res = await fetch(`${API}/api/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'siddhrajsinh.atodaria@gruve.ai' }),
  });
  const data = await res.json() as any;
  return data.token;
}

let cycle = 0;

async function sendReadings(token: string) {
  cycle++;
  const ts = new Date().toISOString();
  const drift = cycle * 0.03; // +0.03°C per cycle = +1.8°C per minute

  // Normal operating: Freezers at -18°C, Chillers at 4°C
  const fa = -18 + Math.sin(cycle / 10) * 0.5 + (Math.random() - 0.5) * 0.4;
  const fb = -18 + drift + Math.sin(cycle / 8) * 0.3 + (Math.random() - 0.5) * 0.3; // DRIFTING!
  const cc = 4 + Math.sin(cycle / 12) * 0.3 + (Math.random() - 0.5) * 0.2;
  const cd = 4 + Math.sin(cycle / 15) * 0.2 + (Math.random() - 0.5) * 0.2;

  const readings = [
    { asset_external_id: 'fridge-a', tag_key: 'temperature', ts, value: Math.round(fa * 100) / 100, tag_metadata: { unit: 'C', display_name: 'Temperature' } },
    { asset_external_id: 'fridge-b', tag_key: 'temperature', ts, value: Math.round(fb * 100) / 100, tag_metadata: { unit: 'C', display_name: 'Temperature' } },
    { asset_external_id: 'chiller-c', tag_key: 'temperature', ts, value: Math.round(cc * 100) / 100, tag_metadata: { unit: 'C', display_name: 'Temperature' } },
    { asset_external_id: 'chiller-d', tag_key: 'temperature', ts, value: Math.round(cd * 100) / 100, tag_metadata: { unit: 'C', display_name: 'Temperature' } },
  ];

  const res = await fetch(`${API}/v1/physiq/readings/batch`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ site_id: SITE_ID, readings }),
  });
  const result = await res.json() as any;

  const fbTemp = readings[1].value;
  console.log(`[${ts}] Cycle ${cycle} | wrote ${result.written} | Freezer B: ${fbTemp}°C (drift: +${drift.toFixed(2)}°C)`);

  // Every 6 cycles (60 seconds), run detection
  if (cycle % 6 === 0) {
    console.log('  Scanning all 4 assets for anomalies...');
    for (const id of ['fridge-a', 'fridge-b', 'chiller-c', 'chiller-d']) {
      const det = await fetch(`${API}/v1/physiq/assets/${id}/detect-anomalies`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      const d = await det.json() as any;
      await fetch(`${API}/v1/physiq/assets/${id}/score-health`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (d.anomalies_created > 0) console.log(`  >> ${id}: ${d.anomalies_created} NEW ANOMALIES DETECTED!`);
    }
  }
}

async function main() {
  const token = await getToken();
  console.log('=== Cold Chain Live Feed ===');
  console.log(`Site: ${SITE_ID}`);
  console.log('Sending readings every 10 seconds. Detection every 60 seconds.');
  console.log('Freezer B is slowly drifting warmer (compressor degradation simulation).');
  console.log('');
  console.log('WHAT TO DO NOW:');
  console.log('  1. Open http://localhost:3001/physiq in your browser');
  console.log('  2. Click "Cold Storage DC - Mumbai" to see the 4 assets');
  console.log('  3. Click "Freezer Unit B (drifting)" to watch the chart');
  console.log('  4. Refresh the page every 30 seconds to see new data');
  console.log('  5. After ~5 minutes, anomalies will appear on Freezer B');
  console.log('');
  console.log('Press Ctrl+C to stop.');
  console.log('---');

  setInterval(() => sendReadings(token), 10_000);
  await sendReadings(token); // First cycle immediately
}

main().catch(console.error);
```

### Step 3 — Run the live script (Terminal 3)

```bash
npx tsx apps/api/scripts/cold-chain-live.ts
```

**What you see in Terminal 3:**
```
=== Cold Chain Live Feed ===
Site: site-cold-dc
Sending readings every 10 seconds. Detection every 60 seconds.
Freezer B is slowly drifting warmer (compressor degradation simulation).

WHAT TO DO NOW:
  1. Open http://localhost:3001/physiq in your browser
  2. Click "Cold Storage DC - Mumbai" to see the 4 assets
  3. Click "Freezer Unit B (drifting)" to watch the chart
  4. Refresh the page every 30 seconds to see new data
  5. After ~5 minutes, anomalies will appear on Freezer B

Press Ctrl+C to stop.
---
[2026-04-08T10:30:00Z] Cycle 1 | wrote 4 | Freezer B: -17.97°C (drift: +0.03°C)
[2026-04-08T10:30:10Z] Cycle 2 | wrote 4 | Freezer B: -17.91°C (drift: +0.06°C)
[2026-04-08T10:30:20Z] Cycle 3 | wrote 4 | Freezer B: -17.88°C (drift: +0.09°C)
...
[2026-04-08T10:31:00Z] Cycle 6 | wrote 4 | Freezer B: -17.78°C (drift: +0.18°C)
  Scanning all 4 assets for anomalies...
[2026-04-08T10:31:10Z] Cycle 7 | wrote 4 | Freezer B: -17.73°C (drift: +0.21°C)
...
[2026-04-08T10:35:00Z] Cycle 30 | wrote 4 | Freezer B: -17.10°C (drift: +0.90°C)
  Scanning all 4 assets for anomalies...
...
[2026-04-08T10:40:00Z] Cycle 60 | wrote 4 | Freezer B: -16.20°C (drift: +1.80°C)
  Scanning all 4 assets for anomalies...
  >> fridge-b: 1 NEW ANOMALIES DETECTED!
```

**What you see in the browser (refresh every 30 seconds):**

| Time | What to look at | What you see |
|------|----------------|-------------|
| 0 min | `/physiq` control tower | "Cold Storage DC - Mumbai" — health `—`, 0 anomalies |
| 1 min | Click into the site → assets | 4 assets, all health `—` (need more readings for scoring) |
| 2 min | Click "Freezer Unit B" → chart | Temperature chart starts building, slight upward slope visible |
| 3 min | Refresh asset page | Chart shows clear upward trend. Other freezers are flat. |
| 5 min | Refresh asset page | Anomaly appears! Red anomaly entry in the Anomalies section. Health drops. |
| 8 min | Go back to `/physiq` → Refresh | Freezer B shows red health, others stay green. Agent can answer questions about it. |

**Stop the script:** Press `Ctrl+C` in Terminal 3.

---

## Example 3: CSV Import — Upload a File, See It in PhysIQ <a id="example-3-csv-import"></a>

**What you will build:** Read a CSV file of historical sensor data and import it into PhysIQ.

**Where to run:** Terminal 3

### Step 1 — Create a CSV file

Save this as `apps/api/scripts/sample-readings.csv`:

```csv
asset_id,tag,timestamp,value,unit
CNC-01,spindle_temp,2026-04-08T08:00:00Z,47.2,C
CNC-01,spindle_temp,2026-04-08T08:01:00Z,47.5,C
CNC-01,spindle_temp,2026-04-08T08:02:00Z,47.1,C
CNC-01,spindle_temp,2026-04-08T08:03:00Z,47.8,C
CNC-01,spindle_temp,2026-04-08T08:04:00Z,48.0,C
CNC-01,spindle_temp,2026-04-08T08:05:00Z,47.3,C
CNC-01,spindle_temp,2026-04-08T08:06:00Z,47.6,C
CNC-01,spindle_temp,2026-04-08T08:07:00Z,47.9,C
CNC-01,spindle_temp,2026-04-08T08:08:00Z,52.1,C
CNC-01,spindle_temp,2026-04-08T08:09:00Z,56.8,C
CNC-01,spindle_temp,2026-04-08T08:10:00Z,63.2,C
CNC-01,spindle_temp,2026-04-08T08:11:00Z,47.0,C
CNC-01,vibration,2026-04-08T08:00:00Z,2.1,mm/s
CNC-01,vibration,2026-04-08T08:01:00Z,2.0,mm/s
CNC-01,vibration,2026-04-08T08:02:00Z,2.2,mm/s
CNC-01,vibration,2026-04-08T08:03:00Z,2.1,mm/s
CNC-01,vibration,2026-04-08T08:04:00Z,2.3,mm/s
CNC-01,vibration,2026-04-08T08:05:00Z,2.0,mm/s
CNC-01,vibration,2026-04-08T08:06:00Z,2.1,mm/s
CNC-01,vibration,2026-04-08T08:07:00Z,2.0,mm/s
CNC-01,vibration,2026-04-08T08:08:00Z,3.8,mm/s
CNC-01,vibration,2026-04-08T08:09:00Z,4.5,mm/s
CNC-01,vibration,2026-04-08T08:10:00Z,5.2,mm/s
CNC-01,vibration,2026-04-08T08:11:00Z,2.1,mm/s
```

### Step 2 — Save the import script

Save as `apps/api/scripts/csv-to-physiq.ts`:

```typescript
/**
 * csv-to-physiq.ts — Import a CSV file into PhysIQ
 * 
 * RUN FROM: Terminal 3 (project root)
 * COMMAND:  npx tsx apps/api/scripts/csv-to-physiq.ts apps/api/scripts/sample-readings.csv site-real-factory
 * 
 * ARGS:
 *   1. Path to CSV file
 *   2. Site ID (must exist already — create via sites/batch first)
 * 
 * CSV FORMAT:
 *   asset_id,tag,timestamp,value,unit
 *   CNC-01,spindle_temp,2026-04-08T08:00:00Z,47.2,C
 *   
 * The asset_id column maps to external_id. Asset must exist in the site.
 */

import * as fs from 'fs';

const API = 'http://localhost:4001';

async function main() {
  const csvPath = process.argv[2];
  const siteId = process.argv[3];

  if (!csvPath || !siteId) {
    console.log('Usage: npx tsx apps/api/scripts/csv-to-physiq.ts <csv-file> <site-id>');
    console.log('Example: npx tsx apps/api/scripts/csv-to-physiq.ts apps/api/scripts/sample-readings.csv site-real-factory');
    process.exit(1);
  }

  // Get token
  const tokenRes = await fetch(`${API}/api/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'siddhrajsinh.atodaria@gruve.ai' }),
  });
  const { token } = await tokenRes.json() as any;
  console.log('Authenticated.');

  // Read CSV
  const raw = fs.readFileSync(csvPath, 'utf-8');
  const lines = raw.trim().split('\n');
  const header = lines[0].split(',');
  console.log(`CSV: ${lines.length - 1} rows, columns: ${header.join(', ')}`);

  // Parse rows into readings
  const readings = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 4) continue;
    readings.push({
      asset_external_id: `asset-${cols[0].trim().toLowerCase()}`,
      tag_key: cols[1].trim(),
      ts: cols[2].trim(),
      value: parseFloat(cols[3].trim()),
      tag_metadata: cols[4] ? { unit: cols[4].trim(), display_name: cols[1].trim().replace(/_/g, ' ') } : undefined,
    });
  }
  console.log(`Parsed ${readings.length} readings.`);

  // Send to PhysIQ
  const res = await fetch(`${API}/v1/physiq/readings/batch`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ site_id: siteId, readings }),
  });
  const result = await res.json() as any;
  console.log(`Ingested: ${result.written} readings written.`);

  // Get unique assets and run detection
  const assetIds = [...new Set(readings.map((r) => r.asset_external_id))];
  for (const assetId of assetIds) {
    console.log(`Detecting anomalies for ${assetId}...`);
    const det = await fetch(`${API}/v1/physiq/assets/${assetId}/detect-anomalies`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const d = await det.json() as any;
    console.log(`  Scanned ${d.scanned_tags} tags → ${d.anomalies_created} anomalies`);

    await fetch(`${API}/v1/physiq/assets/${assetId}/score-health`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    console.log(`  Health scored.`);
  }

  console.log('\nDone! Open http://localhost:3001/physiq to see the results.');
}

main().catch(console.error);
```

### Step 3 — Run the import (Terminal 3)

Make sure `site-real-factory` and `asset-cnc-01` exist from Example 1. Then:

```bash
npx tsx apps/api/scripts/csv-to-physiq.ts apps/api/scripts/sample-readings.csv site-real-factory
```

**Expected output:**
```
Authenticated.
CSV: 24 rows, columns: asset_id, tag, timestamp, value, unit
Parsed 24 readings.
Ingested: 24 readings written.
Detecting anomalies for asset-cnc-01...
  Scanned 2 tags → 2 anomalies
  Health scored.

Done! Open http://localhost:3001/physiq to see the results.
```

**Check the UI:** The CNC Mill now has 2 tags (spindle_temp + vibration), charts show the spike at 08:08-08:10, and anomalies are detected.

---

## Example 4: MQTT Edge Gateway — Node.js Bridge <a id="example-4-mqtt-edge-gateway"></a>

**What you will build:** A Node.js script that simulates an MQTT gateway. It sends readings via the `/bridge/mqtt` endpoint which automatically tags data with `source_bridge: mqtt` and `origin: edge`.

**Where to run:** Terminal 3

Save as `apps/api/scripts/mqtt-sim.ts`:

```typescript
/**
 * mqtt-sim.ts — Simulates an MQTT gateway sending edge data to PhysIQ
 * 
 * RUN FROM: Terminal 3
 * COMMAND:  npx tsx apps/api/scripts/mqtt-sim.ts
 * STOP:     Ctrl+C
 * 
 * Sends vibration data every 5 seconds via /bridge/mqtt
 * After 20 cycles, injects a spike to trigger anomaly detection
 */

const API = 'http://localhost:4001';
const SITE_ID = 'site-real-factory';
let cycle = 0;

async function main() {
  const tokenRes = await fetch(`${API}/api/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'siddhrajsinh.atodaria@gruve.ai' }),
  });
  const { token } = await tokenRes.json() as any;

  console.log('=== MQTT Gateway Simulator ===');
  console.log('Sending vibration readings via /bridge/mqtt every 5 seconds.');
  console.log('After 20 cycles (~100 seconds), a spike will be injected.');
  console.log('');

  const tick = async () => {
    cycle++;
    const ts = new Date().toISOString();
    const isSpike = cycle === 21;
    const value = isSpike ? 8.5 : 2.0 + Math.sin(cycle / 7) * 0.3 + (Math.random() - 0.5) * 0.2;

    const res = await fetch(`${API}/v1/physiq/bridge/mqtt`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        site_id: SITE_ID,
        messages: [{ asset_external_id: 'asset-cnc-01', tag_key: 'vibration_edge', ts, value: Math.round(value * 100) / 100 }],
      }),
    });
    const r = await res.json() as any;
    console.log(`[Cycle ${cycle}] ${isSpike ? 'SPIKE! ' : ''}vibration: ${value.toFixed(2)} mm/s → wrote ${r.written} (bridge: ${r.bridge})`);

    if (cycle % 6 === 0 || isSpike) {
      const det = await fetch(`${API}/v1/physiq/assets/asset-cnc-01/detect-anomalies`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      const d = await det.json() as any;
      await fetch(`${API}/v1/physiq/assets/asset-cnc-01/score-health`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (d.anomalies_created > 0) console.log(`  >> ${d.anomalies_created} ANOMALIES DETECTED!`);
    }
  };

  setInterval(tick, 5000);
  await tick();
}

main().catch(console.error);
```

**Run it (Terminal 3):**
```bash
npx tsx apps/api/scripts/mqtt-sim.ts
```

**Check the UI:** On the CNC Mill asset page, a new tag `vibration_edge` appears. Its metadata badges show `source_bridge: mqtt`, `edge_tier: gateway` — confirming edge origin.

---

## How Real-Time Display Works <a id="how-real-time-display-works"></a>

### Current behavior (manual refresh)

PhysIQ pages do NOT auto-refresh. You must:
- Click **Refresh** on `/physiq` (control tower)
- Reload the page (F5) on site detail and asset detail pages
- Click **Run anomaly detection** button on asset pages

This is sufficient for testing and demos.

### Making it auto-refresh

To see charts update automatically while a live script is running, open the browser DevTools console (F12) on any PhysIQ page and paste:

```javascript
// Auto-refresh the page every 15 seconds (for watching live data)
setInterval(() => window.location.reload(), 15000);
console.log('Auto-refresh enabled (every 15 seconds). Close this tab to stop.');
```

This reloads the entire page every 15 seconds. You will see charts, health scores, and anomaly counts update as the live script pushes new data.

### Architecture: How data flows from script to screen

```
Terminal 3: Your script                 Terminal 1: API Server              Browser: UI
─────────────────────                   ──────────────────────              ──────────────
                                        
curl POST /readings/batch  ──────────>  Store in sense_asset_readings
  (every 5-10 seconds)                  Auto-create tags if new
                                        
curl POST /detect-anomalies ─────────>  z-score on last 120 readings
  (every 30-60 seconds)                 Create anomaly if z > 2.0
                                        Fire onPhysiqAnomalyCreated()
                                        Append timeline entry
                                        Trigger Orbit workflows (if configured)
                                        
curl POST /score-health ─────────────>  Run heuristic_v1 + feature_aggregate_v1
  (after detection)                     Store prediction in sense_asset_predictions
                                        Fire onPhysiqHealthChanged() if degraded
                                        
                                                                            User clicks Refresh
                                                                            or page reloads
                                                                                    │
                                                                                    v
                                        GET /v1/physiq/sites  <──────────  fetch('/v1/physiq/sites')
                                        GET /v1/physiq/assets/:id  <─────  fetch('/v1/physiq/assets/:id')
                                        GET .../readings?limit=40  <─────  fetch('.../readings')
                                                                                    │
                                                                                    v
                                                                            Charts render
                                                                            Health scores update
                                                                            Anomaly list updates
```

---

## Checklist — Connecting Your Own Data Source <a id="checklist"></a>

```
PREPARATION (one-time):
  [ ] Terminal 1 running: cd apps/api && pnpm dev
  [ ] Terminal 2 running: cd apps/web && pnpm dev
  [ ] Got auth token (see "Get your auth token" above)
  [ ] Got project ID (see "Get your project ID" above)
  
REGISTER YOUR PHYSICAL ASSETS (one-time):
  [ ] Created site via POST /v1/physiq/sites/batch
  [ ] Created assets via POST /v1/physiq/assets/batch
  [ ] Verified on UI: /physiq → click your site → assets visible
  
BUILD YOUR DATA PIPELINE (write once, runs forever):
  [ ] Write a script that reads from your data source
  [ ] Script calls POST /v1/physiq/readings/batch every N seconds
  [ ] Script calls POST /v1/physiq/assets/:id/detect-anomalies every 30-60 seconds
  [ ] Script calls POST /v1/physiq/assets/:id/score-health after detection
  [ ] Test: run script for 5 minutes and verify data appears in UI

OPTIONAL ENHANCEMENTS:
  [ ] Install workflow templates (on /physiq page → Install button)
  [ ] Configure Orbit agent (site detail → agent settings)
  [ ] Use /bridge/mqtt endpoint for edge-origin tracking
  [ ] Schedule script as a cron job / Windows Task / systemd service
```

---

## FAQ <a id="faq"></a>

**Q: Where exactly do I run `npx tsx apps/api/scripts/...`?**
A: In **Terminal 3**, from the project root directory: `c:\Users\SiddhrajsinhAtodaria\OneDrive - Gruve AI\Desktop\2026\GAI - Cursor`

**Q: Do I need to keep Terminal 1 and 2 running?**
A: Yes. Terminal 1 is the API server (receives your data). Terminal 2 is the web app (shows the UI). Both must be running.

**Q: Can I use Postman instead of curl?**
A: Yes. Import the Postman collection above. Set the `token` and `project_id` variables. Run requests in order.

**Q: Why don't charts update automatically?**
A: The UI fetches data on page load and on manual refresh. Paste the auto-refresh JavaScript snippet in DevTools console to see live updates. Or just press F5 every 30 seconds.

**Q: My readings show `"written": 0` — why?**
A: The asset's `external_id` doesn't match the `asset_external_id` in your readings. Check: the readings use `asset_external_id: "asset-cnc-01"` and the asset was created with `external_id: "asset-cnc-01"`. These must match exactly.

**Q: Detection returns `"anomalies_created": 0` even after a spike — why?**
A: You need at least ~20 normal readings before a spike can be detected. The z-score needs a baseline (mean + std dev) to compare against. Send more normal readings first, then inject the spike.

**Q: How do I reset all PhysIQ data and start fresh?**
A: Delete the site — it cascade-deletes all assets, tags, readings, anomalies, and predictions:
```bash
curl -s -X DELETE "http://localhost:4001/v1/physiq/sites/site-real-factory" \
  -H "Authorization: Bearer $TOKEN"
```
Then re-create from Step 1.

**Q: Can I import from a real MQTT broker?**
A: Yes. Replace the simulation in `mqtt-sim.ts` with a real MQTT client (`npm install mqtt`). Subscribe to your broker topics, parse the messages, and call `/bridge/mqtt` with the readings. The Postman collection shows the exact JSON format.

**Q: What is the difference between `/readings/batch` and `/bridge/mqtt`?**
A: Same data format, same storage. The bridge endpoints automatically add metadata: `source_bridge: "mqtt"`, `edge_tier: "gateway"`, `origin: "edge"` to every reading. Use `/bridge/mqtt` when data comes from an edge gateway so you can trace data provenance.
