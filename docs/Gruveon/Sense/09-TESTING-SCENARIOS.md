# Gruveon Sense — Complete Testing & Demo Scenarios

> **Last Updated:** 2026-04-02 (51 scenarios complete; dashboard builder, orbit agent integration, smart discovery, cosmos dynamic satellites, multi-endpoint connector config added)
> **Purpose:** Step-by-step instructions to test every Sense feature end-to-end, covering happy paths, edge cases, error handling, and security.
> **Audience:** Anyone who can access the Gruveon UI and run curl commands.
> **Status Key:** ⏳ Not Run | ✅ Passed | ❌ Failed | ⚠️ Partial

---

## How Sense Works (Quick Recap)

```
External Data Source (CSV / REST API / Salesforce / ...)
      ↓  (Connector added → sync triggered)
Schema Discovery  →  AI Enrichment (descriptions, types)
      ↓
sense_records (SQLite, JSON data column)
      ↓
Relationship Detection (heuristic + AI) → Qdrant Vector Index
      ↓
Auto Dashboard Generation (AI layout → KPI + Charts + Tables)
      ↓
AI Chat (RAG over Qdrant) → SQL execution → Refined answer
      ↓
Enterprise: Share Links · PDF Export · Audit Log · Data Catalog
```

---

## Environment

| Service | URL |
|---------|-----|
| Web UI | http://localhost:3001 |
| API | http://localhost:4001 |
| AI Service | http://localhost:8001 |
| Qdrant | http://localhost:6333 |

---

## Starting the Services

Open **3 separate terminals** and run one command per terminal. All 3 must be running before testing.

### Terminal 1 — API Gateway (Node.js, port 4001)

```bash
cd "apps/api"
pnpm dev
```

### Terminal 2 — AI Service (Python FastAPI, port 8001)

```bash
cd "apps/ai-service"
uvicorn app.main:app --port 8001 --reload
```

### Terminal 3 — Web App (Next.js, port 3001)

```bash
cd "apps/web"
pnpm dev
```

### Verify all services are running

```bash
curl -s http://localhost:4001/health && echo " ← API OK"
curl -s http://localhost:8001/health && echo " ← AI OK"
curl -s http://localhost:6333/healthz && echo " ← Qdrant OK"
# Then open http://localhost:3001 in a browser
```

> **Qdrant** must also be running (Docker or standalone):
> ```bash
> docker run -d -p 6333:6333 qdrant/qdrant
> ```

---

### Get Auth Token

```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo $TOKEN
```

### Quick Variable Setup

```bash
# Set these after creating resources in the scenarios below
PROJECT_ID="your-project-uuid"
CONNECTOR_ID="your-connector-uuid"
DASHBOARD_ID="your-dashboard-uuid"
```

### Keka HRIS Credentials (Gruve tenant)

```bash
KEKA_BASE_URL="https://gruve.keka.com"
KEKA_CLIENT_ID="2d58db66-c0fc-4b60-b06e-8712c2820237"
KEKA_CLIENT_SECRET="F5yg4ZKNBDLMq2twgVmR"
KEKA_API_KEY="vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg="
```

**Confirmed live data (as of 2026-03-22):**

| Object | Endpoint | Live Count |
|--------|----------|-----------|
| `employees` | `/hris/employees` | **955** |
| `departments` | `/hris/departments` | **55** |
| `locations` | `/hris/locations` | **23** |
| `job_titles` | `/hris/jobtitles` | **473** |

---

## Progress Tracker

| # | Title | Phase | Status |
|---|-------|-------|--------|
| 1 | Project Lifecycle — Create, List, Update, Delete | Foundation | ✅ |
| 2 | CSV Upload — Basic Happy Path | Connector Engine | ✅ |
| 3 | CSV Upload — Edge Cases (empty, malformed, duplicates) | Connector Engine | ✅ |
| 4 | REST API Connector — Public JSON Endpoint | Connector Engine | ✅ |
| 5 | REST API Connector — Auth Methods (Bearer, API Key, Basic) | Connector Engine | ✅ |
| 6 | Salesforce Connector — Object Discovery & Sync | Connector Engine | ✅ |
| 7 | Schema Discovery — Column Types & AI Descriptions | AI Schema | ✅ |
| 8 | Relationship Detection — Heuristic FK | AI Schema | ✅ |
| 9 | Relationship Detection — Manual Add & Delete | AI Schema | ✅ |
| 10 | Vector Indexing — Trigger & Progress Bar | AI Schema | ✅ |
| 11 | Sync Scheduler — Frequency Settings | Sync Engine | ✅ |
| 12 | BullMQ Queue Sync — Async Dispatch & Polling | Sync Engine | ✅ |
| 13 | Sync History — Timeline & Status Icons | Sync Engine | ✅ |
| 14 | Auto Dashboard Generation — AI Layout | Dashboard | ✅ |
| 15 | Dashboard KPI Components — Aggregation Types | Dashboard | ✅ |
| 16 | Dashboard Chart Components — All Four Types | Dashboard | ✅ |
| 17 | Dashboard Table Component — Pagination | Dashboard | ✅ |
| 18 | Dashboard Insight & Summary Components | Dashboard | ✅ |
| 18a | Dashboard Builder — Drag & Drop, Edit, Add Components | Dashboard Builder | ✅ |
| 18b | Dashboard AI Prompt — Error Handling & Suggestions | Dashboard Builder | ✅ |
| 19 | AI Chat — Basic Natural Language Questions | AI Chat | ✅ |
| 20 | AI Chat — Aggregate Queries (count, sum, avg) | AI Chat | ✅ |
| 21 | AI Chat — Suggested Questions | AI Chat | ✅ |
| 22 | AI Chat — Markdown Rendering in Responses | AI Chat | ✅ |
| 23 | AI Chat — History Persistence (localStorage) | AI Chat | ✅ |
| 23a | Orbit Agent Integration — One-Click Setup | AI Chat + Agent | ✅ |
| 24 | ER Diagram — Table Nodes & FK Arrows | Relationship Intelligence | ✅ |
| 25 | Record Drill-Down — Click to Open Drawer | Relationship Intelligence | ✅ |
| 26 | Related Records — Follow FK Graph | Relationship Intelligence | ✅ |
| 27 | Data Quality Scores per Column | Relationship Intelligence | ✅ |
| 28 | Cross-Table Search | Relationship Intelligence | ✅ |
| 29 | Audit Log — Action Tracking | Enterprise | ✅ |
| 30 | Dashboard Share Link — Create, Copy, Revoke | Enterprise | ✅ |
| 31 | Public Share Page — Renders Live Charts | Enterprise | ✅ |
| 32 | PDF Export — Download Dashboard | Enterprise | ✅ |
| 33 | Data Catalog — Search Tables & Columns | Enterprise | ✅ |
| 34 | Command Center — Aggregate Stats | Enterprise | ✅ |
| 35 | Error Case — AI Service Down (graceful fallback) | Resilience | ✅ |
| 36 | Error Case — Redis Down (sync fallback) | Resilience | ✅ |
| 37 | Error Case — Invalid CSV Format | Resilience | ✅ |
| 38 | Security — SQL Injection Attempt via Chat | Security | ✅ |
| 39 | Security — Column Name Injection in Component Config | Security | ✅ |
| 40 | Security — Revoked Share Token Returns 404 | Security | ✅ |
| 41 | Edge Case — Empty Table (zero records) | Edge Cases | ✅ |
| 42 | Edge Case — Large CSV (1000+ rows) | Edge Cases | ✅ |
| 43 | Edge Case — Duplicate External IDs (idempotent sync) | Edge Cases | ✅ |
| 44 | Multi-Connector Project — Two Connectors, One Project | Advanced | ✅ |
| 45 | Full E2E Demo — CSV → Schema → Dashboard → Chat → Share | E2E Demo | ✅ |
| 46 | Keka — Test Connection & Credential Validation | Keka HRIS | ✅ |
| 46a | Keka — Smart Endpoint Discovery (auto-probe 10 endpoints) | Keka HRIS | ✅ |
| 47 | Keka — Schema Discovery (Employees, Departments, Locations, Job Titles) | Keka HRIS | ✅ |
| 48 | Keka — Full Data Sync (955 Employees) | Keka HRIS | ✅ |
| 49 | Keka — AI Dashboard Generation (Headcount, Tenure, Dept KPIs) | Keka HRIS | ✅ |
| 50 | Keka — AI Chat (HR Questions, Aggregates, Suggested Queries) | Keka HRIS | ✅ |
| 51 | Multi-Endpoint Connector — One Connection, Multiple Tables | Connector Flexibility | ✅ |

---

## Quick UI Path Reference

Use this table to navigate directly to each scenario from the browser — no curl needed.

| # | Scenario | Browser path | Key UI action |
|---|----------|-------------|---------------|
| 1 | Project lifecycle | `http://localhost:3001/sense` | **New Project** button (top-right) |
| 2 | CSV upload | Project → Overview tab | **+ Add Connector** → Upload CSV tab → upload file |
| 3 | CSV edge cases | Project → Overview tab | Upload edge-case files (empty, quoted, partial) |
| 4 | REST API connector | Project → Overview tab | **+ Add Connector** → My Connections (or "Create one on Connectors page →") → Configure gear icon |
| 5 | REST API auth methods | Project → Overview tab | Configure gear icon → change Auth Type dropdown → Test Connection |
| 6 | Salesforce connector | Project → Overview tab | **+ Add Connector** → My Connections → select SF org → Configure |
| 7 | Schema discovery | Project → **Data tab** → select table | Click **✨ AI Describe** button in schema card header |
| 8 | Relationship detection | Project → **Overview tab** → Relationships card | Click **Re-detect** |
| 9 | Manual relationships | Project → Overview tab → Relationships card | Click **+ Add** → fill dropdowns → Add Relationship |
| 10 | Vector indexing | Project → **Overview tab** → Vector Index card | Click **Index Now**, watch progress bar |
| 11 | Sync frequency | Project → Overview tab → connector card | Change the **frequency dropdown** on the card |
| 12 | BullMQ queue sync | Project → Overview tab → connector card | Click **Queue Sync** button; watch status badge change |
| 13 | Sync history | Project → **Overview tab** → bottom of page | Sync History timeline — click error rows to expand |
| 14 | AI dashboard generation | Project → **Dashboards tab** | Click **AI Generate** → wait for violet → green banner |
| 15 | KPI components | Dashboard viewer | Observe aggregation badge (COUNT/SUM/AVG/MAX/MIN) on KPI tiles |
| 16 | Chart components | Dashboard viewer | Observe LINE/BAR/AREA/PIE type badges; hover for tooltips |
| 17 | Table pagination | Dashboard viewer | Click **›** Next on a table card; verify "Showing X–Y of Z" |
| 18 | Insight & summary | Dashboard viewer | Click **↻** on an insight card to regenerate |
| 18a | Dashboard builder | Dashboard viewer → **Edit** button | Click **Edit** → add/drag/resize/edit/delete components; AI Prompt or Manual Config |
| 18b | AI prompt errors | Dashboard builder → edit any component | Type bad prompt → see error + clickable suggestions |
| 19 | AI chat basics | Project → click **Ask** button (top-right) | Type a question, press Enter |
| 20 | AI chat aggregates | Chat panel | Ask "How many shipped orders?" — look for green AGGREGATE badge + SQL table |
| 21 | Suggested questions | Chat panel (empty state) | Click any suggested question chip |
| 22 | Markdown rendering | Chat panel | Ask "List all columns with bullet points" — verify real bullets render |
| 23 | Chat persistence | Chat panel | Close panel → re-open → messages still there; refresh page → still there |
| 23a | Orbit agent setup | Project → **Settings tab** → AI Agent card | Toggle ON → auto-setup; verify Ask button appears; copy embed script |
| 24 | ER diagram | Project → **Data tab** → toggle **ER Diagram** | View node boxes and bezier arrows |
| 25 | Record drill-down | Project → Data tab → Records Preview | **Click any row** — drawer slides in from right |
| 26 | Related records | Record drawer | Expand "Related Records" section → click linked table |
| 27 | Data quality | Project → Data tab → select table | Schema table → **Fill %** column (green/yellow/red) |
| 28 | Cross-table search | Project → **Data tab** | Type in the **Search across all tables…** bar |
| 29 | Audit log | API only | `GET /v1/sense/projects/$PROJECT_ID/audit` |
| 30 | Share link | Dashboard viewer → **Share** button (link icon) | Copy URL; click **Revoke** to disable |
| 31 | Public share page | Paste share URL in **incognito** window | No login prompt; charts render with live data |
| 32 | PDF export | Dashboard viewer → **Export PDF** (download icon) | Browser download dialog opens |
| 33 | Data catalog | `http://localhost:3001/sense/catalog` | Search by table/column name |
| 34 | Command center | API only | `GET /v1/sense/command-center` |
| 35 | AI service down | Stop AI service → use any AI feature | Verify graceful fallback messages (no 500 errors) |
| 36 | Redis down | Stop Redis → click Queue Sync | Sync still completes in fallback direct mode |
| 37 | Invalid CSV | Project → Overview → connector → Upload CSV | Upload a `.xlsx` or empty file — error toast |
| 38 | SQL injection via chat | Chat panel | Type `DROP TABLE sense_records; --` — safe answer returned |
| 39 | Column name injection | API only | POST component with injected `column` name in config |
| 40 | Revoked share token | Dashboard → Share → Revoke → revisit URL | 404 error page in browser |
| 41 | Empty table | Upload headers-only CSV → open dashboard | KPI shows `0`; charts show "No data" — no crash |
| 42 | Large CSV (1000+) | Upload `large_test.csv` (1200 rows) | Upload succeeds; charts still render within LIMIT 10 |
| 43 | Duplicate IDs | Upload same CSV twice | Record count stays the same (idempotent upsert) |
| 44 | Multi-connector project | Add 2 connectors to one project | Data tab shows tables from both; FK detected across them |
| 45 | Full E2E demo | Start at `/sense` | Create → Upload → Detect → Index → Dashboard → Chat → Share → PDF |
| 46 | Keka test connection | API only | `POST /v1/sense/keka/test-connection` with gruve.keka.com creds |
| 46a | Keka smart discovery | API + Configure modal | `POST /v1/sense/keka/discover-endpoints` → see 10 endpoints with ✅/❌ status; select objects to sync |
| 47 | Keka schema discovery | Project → Overview → connector → Sync Now | Data tab → 4 tables appear (employees / departments / locations / job_titles) |
| 48 | Keka full sync | Project → Overview → Keka connector card | Sync Now → 1506 records; check Sync History entry |
| 49 | Keka AI dashboard | Project → Dashboards tab → AI Generate | Dashboard with headcount KPIs + dept bar chart + gender pie |
| 50 | Keka AI chat | Project → Ask button | Ask HR questions: headcount, dept, tenure, joiners in 2023 |
| 51 | Multi-endpoint connector | `/connectors` → create connection (Base URL only) → Sense → Configure ⚙ | Add 3 endpoints → Sync → 3 tables from 1 connection |

### 5-Minute Smoke Test (Happy Path Only)

Run these steps in order to verify the core pipeline end-to-end:

```
1.  /sense → New Project "Smoke Test" → Create
2.  Overview → + Add Connector → Upload CSV tab → Name "Orders" → Add
3.  Upload test_orders.csv → verify "8 records imported"
4.  Data tab → confirm test_orders table, 8 rows, correct column types
5.  Overview → Relationships card → Re-detect → verify customer_id FK
6.  Overview → Vector Index card → Index Now → wait for green "All indexed"
7.  Dashboards tab → AI Generate → open dashboard → charts render with real data
8.  Dashboard → Edit → add a KPI via AI prompt "Show total revenue $" → Generate → Apply
9.  Dashboard → drag components to rearrange → Save Layout
10. Click Ask → type "How many orders?" → verify numbered answer
11. Dashboard → Exit Edit → Share (link icon) → copy URL → open in incognito → charts visible
12. Dashboard → Export PDF → file downloads
13. curl .../audit → verify sync.started + dashboard.created + share.created + data.exported
```

### Add Connector — Which Tab to Use

| Connector type | Tab to use | Notes |
|----------------|-----------|-------|
| Upload a CSV file | **Upload CSV** tab | Creates a CSV connector and lets you upload immediately |
| REST API / HTTP endpoint | **My Connections** tab | Go to `/connectors` first → create an HTTP/Webhook connection (fill in Connection Name, Credential, **Base URL**, Endpoint Path) → come back here and it will appear |
| Salesforce org | **My Connections** tab | Must OAuth the org on `/connectors` first |
| Keka HRIS | **My Connections** tab | Add the Keka connector on `/connectors`; credentials stored there |

### HTTP / Webhook Connection — Where Each Field Goes

When creating an HTTP/Webhook connection on `/connectors`, here is exactly what each dialog field does:

**"Add Credential" dialog** (click **Add Credential** button)
| Field | Purpose | Example value |
|-------|---------|---------------|
| Connector type | Always select **HTTP / Webhook** | HTTP / Webhook |
| Credential Name | A label for this auth config | `JSONPlaceholder - No Auth` |
| Authentication Type | How the API authenticates you | `No Authentication` |
| *(shown if Bearer)* Bearer Token | Your bearer token | `eyJhb...` |
| *(shown if API Key)* API Key | Your API key value | `sk_live_abc123` |

**"Connect to HTTP / Webhook" dialog** (click connector → Connect)
| Field | Purpose | Example value |
|-------|---------|---------------|
| Connection Name | A label for this connection | `JSON Place Holder` |
| Credential | Select from credentials you added | `JSONPlaceholder - No Auth` |
| **Base URL** ⭐ | Root domain of the API | `https://jsonplaceholder.typicode.com` |
| Endpoint Path | Path to the data resource | `/posts` |
| Data Key *(optional)* | Key to unwrap wrapped responses | `data` (or leave blank) |

---

## Prerequisites

Before starting any scenario, verify:

1. **All services running:**
   ```bash
   curl -s http://localhost:4001/health && echo "API OK"
   curl -s http://localhost:8001/health && echo "AI OK"
   curl -s http://localhost:6333/healthz && echo "Qdrant OK"
   ```
2. **At least one LLM connector configured:** Settings → LLM Connector → add OpenAI key
3. **At least one Vector connector configured:** Settings → Vector Connector → Qdrant URL = `http://localhost:6333`
4. **Auth token obtained** (see above)
5. **Sample CSV ready:** Create `test_orders.csv` with the content shown in Scenario 2

---

## Sample Test Data

### test_orders.csv
```csv
order_id,customer_id,customer_name,product,quantity,unit_price,status,order_date
ORD-001,CUST-101,Alice Johnson,Laptop,1,1299.99,shipped,2024-01-15
ORD-002,CUST-102,Bob Smith,Mouse,2,29.99,delivered,2024-01-16
ORD-003,CUST-101,Alice Johnson,Keyboard,1,89.99,pending,2024-01-17
ORD-004,CUST-103,Carol White,Monitor,1,399.99,shipped,2024-01-18
ORD-005,CUST-102,Bob Smith,Webcam,1,79.99,cancelled,2024-01-19
ORD-006,CUST-104,David Lee,Laptop,2,1299.99,delivered,2024-01-20
ORD-007,CUST-103,Carol White,Mouse,3,29.99,delivered,2024-01-21
ORD-008,CUST-105,Eve Turner,Keyboard,1,89.99,shipped,2024-01-22
```

### test_customers.csv
```csv
customer_id,name,email,city,tier,signup_date
CUST-101,Alice Johnson,alice@example.com,New York,gold,2023-06-01
CUST-102,Bob Smith,bob@example.com,Chicago,silver,2023-07-15
CUST-103,Carol White,carol@example.com,Houston,gold,2023-08-20
CUST-104,David Lee,david@example.com,Phoenix,bronze,2023-09-10
CUST-105,Eve Turner,eve@example.com,San Francisco,silver,2023-10-05
```

---

## Scenario 1: Project Lifecycle — Create, List, Update, Delete

**Phase:** Foundation
**Features:** Project CRUD, icon picker, stats bar, 4-tab project detail
**Time:** ~5 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| List projects | `GET /v1/sense/projects` | Returns all projects with denormalized counts (connectors, records, dashboards) |
| Create project | `POST /v1/sense/projects` | Inserts row in `sense_projects`; `icon` defaults to `🔍` |
| Get project | `GET /v1/sense/projects/:id` | Also includes `table_count` |
| Update project | `PATCH /v1/sense/projects/:id` | Partial updates: `name`, `description`, `icon`, `status` |
| Delete project | `DELETE /v1/sense/projects/:id` | Cascade deletes: connectors → tables → columns → records → dashboards |
| Frontend page | `apps/web/src/app/(app)/sense/page.tsx` | Shows project card grid + stats bar |
| Project detail | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | 4 tabs: Overview, Data, Dashboards, Settings |

**Stats bar** on the main `/sense` page shows:
- Total projects count
- Sum of `record_count` across all projects
- Sum of `dashboard_count` across all projects

### Step 1 — Create a project via UI

> 🖥️ **On Screen:** Navigate to `http://localhost:3001/sense`
> 🖱️ **Action:** Click **New Project** (blue button, top-right of the page)
> ✅ **Expected:** A modal dialog opens with name, description, and icon fields
> 🖱️ **Action:** Click the icon selector → choose `📊`
> 🖱️ **Action:** Enter Name = `Order Analytics`
> 🖱️ **Action:** Enter Description = `Sales order data from CSV files`
> 🖱️ **Action:** Click **Create Project**
> ✅ **Expected:** Modal closes; project card `📊 Order Analytics` appears in the grid
> ✅ **Expected:** Stats bar updates to show 1 Project

### Step 2 — Verify via API

```bash
# List all projects
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects" \
  | jq '.projects[] | {id, name, icon, connector_count, record_count, dashboard_count}'
# Expected: {"id":"<uuid>","name":"Order Analytics","icon":"📊","connector_count":0,"record_count":0,"dashboard_count":0}

# Save PROJECT_ID
PROJECT_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects" \
  | jq -r '.projects[] | select(.name == "Order Analytics") | .id')
echo "PROJECT_ID=$PROJECT_ID"
```

### Step 3 — Navigate to project detail

> 🖱️ **Action:** Click the `Order Analytics` card
> ✅ **Expected:** Project detail page loads at `/sense/projects/<uuid>`
> ✅ **Expected:** 4 tabs visible: **Overview** · **Data** · **Dashboards** · **Settings**
> ✅ **Expected:** Overview tab shows: 0 connectors, 0 records, 0 tables, 0 dashboards

### Step 4 — Update project description

```bash
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"description": "Updated: Sales + Customer data"}' \
  | jq '{name: .project.name, description: .project.description}'
# Expected: {"name": "Order Analytics", "description": "Updated: Sales + Customer data"}
```

> 🖥️ **UI:** Settings tab → Edit project → change description → Save
> ✅ **Expected:** Description field updates in the UI without full page reload

### Step 5 — Update icon via UI

> 🖱️ **Action:** Settings tab → click the icon button → select a different emoji → Save
> ✅ **Expected:** New icon reflected immediately in the header and on the main `/sense` grid

```bash
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"icon": "🚀"}' | jq '.project.icon'
# Expected: "🚀"
```

### Step 6 — Delete project (cleanup — run last)

```bash
curl -s -X DELETE "http://localhost:4001/v1/sense/projects/$PROJECT_ID" \
  -H "Authorization: Bearer $TOKEN" | jq .
# Expected: {"ok": true}

# Verify gone
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID" | jq .error
# Expected: "Not found"
```

> ⚠️ **Note:** Deleting a project cascade-deletes ALL connectors, tables, columns, records, and dashboards. This cannot be undone.

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| "name is required" error | Empty name field | Fill in the project name before submitting |
| Project card doesn't appear | Browser cache | Hard refresh the page |
| PATCH returns "Nothing to update" | Body sent has no known fields | Use `name`, `description`, `icon`, or `status` as keys |

---

## Scenario 2: CSV Upload — Basic Happy Path

**Phase:** Connector Engine
**Status:** ✅ Implemented
**Features:** Add CSV connector (via "Upload CSV" tab in dialog), upload file, schema discovery, record extraction
**Time:** ~10 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Backend route | `apps/api/src/routes/sense.ts` — `POST /v1/sense/projects/:id/connectors/:connId/upload` | Accepts multipart file, parses CSV, discovers schema, inserts records |
| CSV parser | `apps/api/src/services/sense/connectors/csv.ts` — `processCsvBuffer()` | Pure-JS CSV parser (handles quoted commas, `\r\n`), auto-detects column types |
| Schema persistence | `apps/api/src/services/sense/schema-discovery.ts` — `persistDiscoveredSchema()` | Upserts `sense_tables` + `sense_columns` rows |
| Record storage | `sense_records` table | One row per CSV row; `external_id` = value of `id`/`_id` column or `row_N` |
| Frontend | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` — `handleCsvUpload()` | Sends `FormData` with `Authorization: Bearer <token>` header |

---

### Step 0 — Get an auth token

```bash
export TOKEN=$(curl -s -X POST http://localhost:4001/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai","password":"<your-password>"}' \
  | jq -r '.token')
echo $TOKEN
```

### Step 1 — Create a project (if not already done)

```bash
export PROJECT_ID=$(curl -s -X POST http://localhost:4001/v1/sense/projects \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Order Analytics","icon":"📊"}' \
  | jq -r '.project.id')
echo $PROJECT_ID
```

### Step 2 — Add a CSV connector

> 🖥️ **On Screen:** Project detail → Overview tab → click **+ Add Connector**
> 🖱️ **Action:** Choose **Upload CSV** tab, enter Name = `Orders CSV`, click **Add Connector**
> ✅ **Expected:** Connector card appears with status badge `idle`

```bash
# Or via API:
export CONNECTOR_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Orders CSV","connector_type":"csv","sync_frequency":"manual"}' \
  | jq -r '.connector.id')
echo $CONNECTOR_ID

# Verify connector status:
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  | jq '.connectors[] | {id, name, status}'
# Expected: { id: "...", name: "Orders CSV", status: "idle" }
```

### Step 3 — Save `test_orders.csv`

```bash
cat > /tmp/test_orders.csv << 'EOF'
order_id,customer_id,customer_name,product,quantity,unit_price,status,order_date
ORD-001,CUST-101,Alice Johnson,Laptop,1,1299.99,shipped,2024-01-15
ORD-002,CUST-102,Bob Smith,Mouse,2,29.99,delivered,2024-01-16
ORD-003,CUST-101,Alice Johnson,Keyboard,1,89.99,pending,2024-01-17
ORD-004,CUST-103,Carol White,Monitor,1,399.99,shipped,2024-01-18
ORD-005,CUST-102,Bob Smith,Webcam,1,79.99,cancelled,2024-01-19
ORD-006,CUST-104,David Lee,Laptop,2,1299.99,delivered,2024-01-20
ORD-007,CUST-103,Carol White,Mouse,3,29.99,delivered,2024-01-21
ORD-008,CUST-105,Eve Turner,Keyboard,1,89.99,shipped,2024-01-22
EOF
```

### Step 4 — Upload the CSV file

> 🖥️ **On Screen:** Connector card shows **Upload CSV** button
> 🖱️ **Action:** Click **Upload CSV**, select `test_orders.csv`
> ✅ **Expected:** Spinner appears, then connector status changes to `connected`, record count = `8`

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/tmp/test_orders.csv" | jq .
```

**Expected response:**
```json
{
  "ok": true,
  "tableName": "test_orders",
  "columns": 8,
  "records": 8,
  "logId": "..."
}
```

### Step 5 — Verify schema was discovered

> 🖱️ **Action:** Click **Data** tab
> ✅ **Expected:** Table `test_orders` appears with 8 columns

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[0] | {name, record_count, columns: [.columns[].name]}'
```

**Expected:**
```json
{
  "name": "test_orders",
  "record_count": 8,
  "columns": ["order_id","customer_id","customer_name","product","quantity","unit_price","status","order_date"]
}
```

**Verify column types auto-detected:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[0].columns[] | {name, data_type}'
```

**Expected type detections:**
| Column | Detected Type |
|--------|--------------|
| `order_id` | `string` |
| `customer_id` | `string` |
| `customer_name` | `string` |
| `product` | `string` |
| `quantity` | `integer` |
| `unit_price` | `number` |
| `status` | `string` |
| `order_date` | `date` |

### Step 6 — Verify records were extracted

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=10" \
  | jq '{total: .total, count: (.records | length), first: .records[0].data}'
```

**Expected:**
```json
{
  "total": 8,
  "count": 8,
  "first": {
    "order_id": "ORD-001",
    "customer_id": "CUST-101",
    "customer_name": "Alice Johnson",
    "product": "Laptop",
    "quantity": 1,
    "unit_price": 1299.99,
    "status": "shipped",
    "order_date": "2024-01-15"
  }
}
```

### Step 7 — Verify connector status updated

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  | jq '.connectors[0] | {status, record_count, last_synced_at}'
# Expected: { status: "connected", record_count: 8, last_synced_at: "..." }
```

### Step 8 — Upload second CSV for relationship testing

```bash
cat > /tmp/test_customers.csv << 'EOF'
customer_id,name,email,city,tier,signup_date
CUST-101,Alice Johnson,alice@example.com,New York,gold,2023-06-01
CUST-102,Bob Smith,bob@example.com,Chicago,silver,2023-07-15
CUST-103,Carol White,carol@example.com,Houston,gold,2023-08-20
CUST-104,David Lee,david@example.com,Phoenix,bronze,2023-09-10
CUST-105,Eve Turner,eve@example.com,San Francisco,silver,2023-10-05
EOF

# Add second connector
export CONN2_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Customers CSV","connector_type":"csv","sync_frequency":"manual"}' \
  | jq -r '.connector.id')

# Upload
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONN2_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/tmp/test_customers.csv" | jq .
# Expected: { "ok": true, "tableName": "test_customers", "columns": 6, "records": 5 }
```

> ✅ **Expected:** Data tab shows two tables: `test_orders` (8 records) + `test_customers` (5 records)

### Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| `401 Unauthorized` | Token expired or missing | Re-run Step 0 to get fresh token |
| `404 CSV connector not found` | Wrong connector ID or connector_type ≠ `csv` | Verify connector type is `csv` via GET connectors |
| `Only CSV/TSV files are supported` | File extension not `.csv`/`.tsv`/`.txt` | Rename file with correct extension |
| `{"error": "..."}` 500 | Schema persistence error | Check API server logs |
| Upload spinner hangs | Frontend auth failure (old code) | Server restart picks up the auth fix |

---

## Scenario 3: CSV Upload — Edge Cases

**Phase:** Connector Engine
**Status:** ✅ Implemented
**Features:** Empty file, quoted commas, duplicate/idempotent re-upload, missing columns, type casting
**Time:** ~15 min

### Implementation Notes

All edge cases are handled by:

| Edge Case | Where handled | Behavior |
|-----------|--------------|----------|
| Empty file (headers only) | `upload` route catch block | Returns `{ ok: true, records: 0 }`, connector stays `idle` |
| Quoted commas / escaped quotes | `splitCSVLine()` in `csv.ts` | State-machine parser tracks `inQuotes` flag |
| Duplicate re-upload | Upsert loop in upload route | `external_id` dedup: UPDATE existing, skip add counter |
| Missing columns in rows | `row[h] = values[idx] ?? ''` + `castValue('')` → `null` | Graceful null fill |
| Type casting | `castValue()` in `csv.ts` | `''`/`null`/`NULL` → `null`, integers, floats, booleans auto-detected |

**Test files** (pre-built, in `apps/web/public/sense-samples/`):
- `edge_empty.csv` — headers only, no data rows
- `edge_quoted.csv` — names/addresses with commas and escaped quotes inside fields
- `edge_partial.csv` — 4 rows with intentional missing values
- `edge_types.csv` — tests all type casts: int, float, bool, null, NULL string

---

### Setup — Create a dedicated edge-case connector

> 🖥️ **On Screen:** Any Sense project → Overview tab
> 🖱️ **Action:** Click **+ Add Connector** → Upload CSV tab → Name = `Edge Case Test` → **Add Connector**

```bash
export EDGE_CONN_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Edge Case Test","connector_type":"csv","sync_frequency":"manual"}' \
  | jq -r '.connector.id')
echo $EDGE_CONN_ID
```

---

### Edge Case 1 — Empty file (headers only)

**Test file:** `edge_empty.csv` (contains only `name,value` header, no rows)

> 🖥️ **On Screen:** Connector card for `Edge Case Test`
> 🖱️ **Action:** Click **Upload CSV** → select `edge_empty.csv`
> ✅ **Expected:** No error toast, connector stays `idle`, record count = 0

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$EDGE_CONN_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/edge_empty.csv" | jq .
```

**Expected response:**
```json
{ "ok": true, "records": 0, "tableName": null, "columns": 0 }
```

**Why it works:** `parseCSV` returns `[]` when fewer than 2 lines. The upload route catches the `"empty"` error and returns `ok: true` instead of a 400.

---

### Edge Case 2 — Quoted commas inside fields

**Test file:** `edge_quoted.csv` — contains `"Smith, John"`, `"123 Main St, New York"`, and `""Suite 5""` (escaped quote)

> 🖱️ **Action:** Click **Upload CSV** → select `edge_quoted.csv`
> ✅ **Expected:** 3 records, `name` field = `Smith, John` (comma kept, not split into two columns)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$EDGE_CONN_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/edge_quoted.csv" | jq .
# Expected: { "ok": true, "records": 3, "columns": 3 }
```

**Verify field values parsed correctly:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=5" \
  | jq '.records[].data | {name, address}'
```

**Expected:**
```json
{ "name": "Smith, John", "address": "123 Main St, New York" }
{ "name": "Doe, Jane", "address": "456 Park Ave, Boston" }
{ "name": "O'Brien, Tom", "address": "789 Elm St, \"Suite 5\", Chicago" }
```

---

### Edge Case 3 — Duplicate / idempotent re-upload

> 🖱️ **Action:** Upload `test_orders.csv` to the **Orders CSV** connector (already has 8 records)
> 🖱️ **Action:** Upload the same `test_orders.csv` **again** to the same connector
> ✅ **Expected:** Still 8 records — not 16. No duplicates created.

```bash
# Upload test_orders.csv twice to same connector
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/test_orders.csv" | jq '.records'
# → 8

curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/test_orders.csv" | jq '.records'
# → 8 (same, no new records added)

# Verify total in DB
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=1" \
  | jq '.total'
# Expected: 8 (not 16)
```

**Why it works:** Each row uses `order_id` as `external_id`. On second upload the route finds existing records and does `UPDATE` (not `INSERT`), so `added` counter stays 0.

> 🖥️ **Verify on UI:** Data tab → `test_orders` table still shows `8 records`

---

### Edge Case 4 — Missing columns in some rows

**Test file:** `edge_partial.csv` — row 2 has no `score`, row 3 has no `name`

> 🖱️ **Action:** Upload `edge_partial.csv` to `Edge Case Test` connector
> ✅ **Expected:** 4 records extracted, missing values shown as `null` in record viewer, no crash

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$EDGE_CONN_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/edge_partial.csv" | jq .
# Expected: { "ok": true, "records": 4, "columns": 4 }
```

**Verify null values:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=10" \
  | jq '.records[].data'
```

**Expected:**
```json
{ "id": 1, "name": "Alice", "score": 95, "notes": "Top performer" }
{ "id": 2, "name": "Bob", "score": null, "notes": "Needs improvement" }
{ "id": 3, "name": null, "score": 88, "notes": null }
{ "id": 4, "name": "Carol", "score": 72, "notes": null }
```

---

### Edge Case 5 — Type auto-casting

**Test file:** `edge_types.csv` — tests int, float, bool, `null`, `NULL` string, zero values

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$EDGE_CONN_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/edge_types.csv" | jq .
# Expected: { "ok": true, "records": 4, "columns": 7 }
```

**Verify types in schema:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name == "edge_types") | .columns[] | {name, data_type}'
```

**Expected type detections:**
| Column | Expected Type | Reason |
|--------|--------------|--------|
| `id` | `integer` | All values are whole numbers |
| `label` | `string` | Mixed text |
| `count` | `integer` | `0`, `999` etc |
| `price` | `number` | Has decimals |
| `is_active` | `boolean` | `castValue()` converts `"true"`/`"false"` to JS booleans → `detectDataType` returns `boolean` |
| `created_date` | `date` | ISO date format |
| `notes` | `string` | Mixed text |

---

### Edge Case 6 — Wrong file type (should reject)

> 🖱️ **Action:** Try uploading a `.xlsx` or `.pdf` file via Upload CSV
> ✅ **Expected:** Error message — `Only CSV/TSV files are supported`

```bash
echo "test" > test.xlsx
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$EDGE_CONN_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test.xlsx" | jq .
# Expected: { "error": "Only CSV/TSV files are supported" }  HTTP 400
```

---

### Summary of all expected responses

| Test File | Records | Columns | Status | Notes |
|-----------|---------|---------|--------|-------|
| `edge_empty.csv` | 0 | 0 | `idle` | Graceful — no crash |
| `edge_quoted.csv` | 3 | 3 | `connected` | Commas preserved in fields |
| `test_orders.csv` × 2 | 8 | 8 | `connected` | Idempotent — no duplicates |
| `edge_partial.csv` | 4 | 4 | `connected` | Missing values → `null` |
| `edge_types.csv` | 4 | 7 | `connected` | Types auto-detected |
| `.xlsx` file | — | — | error | 400 rejected |

---

## Scenario 4: REST API Connector — Public JSON Endpoint

**Phase:** Connector Engine
**Status:** ✅ Implemented
**Features:** REST API connector, public/no-auth, schema auto-discovery, Sync Now, poll status
**Time:** ~15 min
**Public test API:** `https://jsonplaceholder.typicode.com` — free, no auth, always available

> **Overview of the 2-screen flow:**
> Setting up a REST API connector requires two pages:
> 1. **Connectors page** (`/connectors`) — create the HTTP/Webhook connection with Base URL, endpoint path, and credentials
> 2. **Sense project page** — add that connection to your project and sync data
>
> Both steps are shown below with exact screenshots of what you will see on each screen.

---

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Backend connector | `apps/api/src/services/sense/connectors/rest-api.ts` | `RestApiConnector` — fetches JSON, extracts records array, discovers schema |
| Config format | `sense_connectors.config` JSON | `{ baseUrl, authType, authValue?, authHeader?, endpoints: [{name, path, dataKey?}] }` |
| Sync route | `POST /v1/sense/projects/:id/connectors/:connId/sync` | Async — responds `202` + `logId`, runs `runFullSync` in background |
| Poll status | `GET /v1/sense/projects/:id/connectors/:connId/sync/:logId` | Returns `{status, records_synced, error_message}` |
| Connectors page | `/connectors` | Create HTTP/Webhook connection with base URL + endpoint path |
| Frontend config UI | Overview tab → connector card → **Configure** button | Opens REST API config modal to edit endpoints after linking |

---

## PART A — Set up the HTTP connection on the Connectors page

> ⚠️ **Do this first.** The Sense project page needs an existing HTTP connection to show in its "My Connections" list. You create that connection here.

### Step A1 — Go to the Connectors page

1. Open your browser and go to **`http://localhost:3001/connectors`**
2. You will see the **Connectors** page with a list of connectors (HTTP/Webhook, Salesforce, Slack, etc.) and a **My Connections** tab at the top.

---

### Step A2 — Add a Credential for HTTP/Webhook

> **What is a Credential?** A credential stores authentication information (API keys, tokens, passwords). For a public API with no authentication, you still need to create a credential — just select "No Authentication".

1. Click the **"Add Credential"** button (or the **"+"** button in the Credentials section)
2. A dialog will appear titled **"Add Credential"** with these fields:

   | Field | What to fill in |
   |-------|----------------|
   | **Connector type** | Select **HTTP / Webhook** from the dropdown |
   | **Credential Name** | Type: `JSONPlaceholder - No Auth` |
   | **Authentication Type** | Select **No Authentication** |

3. Click **"Add Credential"**
4. ✅ **Expected:** The credential `JSONPlaceholder - No Auth` appears in the Credentials list

> 💡 **If you need Bearer Token auth** (for protected APIs), select "Bearer Token" instead of "No Authentication", then enter your token in the **Bearer Token** field that appears.

---

### Step A3 — Create the HTTP/Webhook Connection

> **What is a Connection?** A connection combines a connector type + a credential + the API endpoint details. It is what Sense will use to fetch data.

1. On the **Connectors** page, find **HTTP / Webhook** in the connector list and click **"Connect"** (or click **"+ New Connection"**)
2. A dialog will appear titled **"Connect to HTTP / Webhook"**
3. Fill in every field as shown:

   | Field | What to fill in | Notes |
   |-------|----------------|-------|
   | **Connection Name** | `JSON Place Holder` | Any name — this is how it appears in Sense |
   | **Credential** | Select `JSONPlaceholder - No Auth` | The credential you created in Step A2 |
   | **Base URL** ⭐ | `https://jsonplaceholder.typicode.com` | The root domain — no trailing slash |
   | **Endpoint Path** | `/posts` | The path to fetch — starts with `/` |
   | **Data Key (optional)** | *(leave blank)* | Leave empty — this API returns a top-level array `[...]` directly |

4. Click **"Create Connection"**
5. ✅ **Expected:** A connection card named `JSON Place Holder` appears in the **My Connections** list on the Connectors page

> 💡 **What is Base URL vs Endpoint Path?**
> - **Base URL** = the root of the API: `https://jsonplaceholder.typicode.com`
> - **Endpoint Path** = the specific resource: `/posts`
> - Combined, the connector will fetch: `https://jsonplaceholder.typicode.com/posts`
>
> **What is Data Key?**
> - Some APIs wrap their data: `{ "data": [...], "meta": {...} }` — if so, enter `data`
> - JSONPlaceholder returns `[{...}, {...}]` directly with no wrapper, so leave this blank

---

## PART B — Add the connection to your Sense project

> Now go to your Sense project and link the HTTP connection you just created.

### Step B1 — Open your Sense project

1. Go to **`http://localhost:3001/sense`**
2. Click on an existing project, OR create a new one:
   - Click **"New Project"** (top-right)
   - Name it `REST API Demo`
   - Click **Create**

---

### Step B2 — Open the "Add Data Connector" dialog

1. On the **project Overview tab**, click the **"+ Add Connector"** button
2. A dialog opens with two tabs:
   - **My Connections** — shows HTTP/Webhook connections you created on the Connectors page
   - **Upload CSV** — for uploading a file instead

---

### Step B3 — Select your HTTP connection

1. Click the **"My Connections"** tab
2. You should see **`JSON Place Holder`** listed (the connection from Step A3)
3. Click **"Add"** next to it
4. ✅ **Expected:** A connector card named `JSON Place Holder` appears on the Overview tab with:
   - A **Configure** button (gear icon ⚙)
   - A **Sync Now** button
   - Status badge: `idle`

> ❌ **Don't see your connection?** Check that it was created in Step A3. You can also click **"Create one on the Connectors page →"** (link at the bottom of the My Connections tab) to go directly to `/connectors`.

---

### Step B4 — (Optional) Edit the connector config

The connection was created with `baseUrl` and `endpointPath` already set from Step A3. You can verify or change these:

1. Click the **Configure** button (⚙) on the connector card
2. A modal opens showing the current config:
   - **Base URL:** `https://jsonplaceholder.typicode.com`
   - **Auth Type:** `none`
   - **Endpoints:** `[{ name: "posts", path: "/posts" }]`
3. You can add more endpoints here (e.g. add `/users` as a second endpoint)
4. Click **Save Config** if you make changes

**Or check/update config via API:**
```bash
# Check current config
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$REST_CONN_ID" \
  | jq '.connector.config'

# Update config (only needed if you want to change it)
curl -s -X PUT \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$REST_CONN_ID/config" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "baseUrl": "https://jsonplaceholder.typicode.com",
      "authType": "none",
      "endpoints": [
        { "name": "posts", "path": "/posts" }
      ]
    }
  }' | jq .
```

---

### Step B5 — Trigger Sync

> 🖥️ **On Screen:** Overview tab → `JSON Place Holder` connector card
> 🖱️ **Action:** Click **Sync Now**
> ✅ **Expected:** Button shows spinner `Syncing…`, connector status → `syncing` → then `connected`

**Or via API:**
```bash
export REST_CONN_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  | jq -r '.connectors[] | select(.name=="JSON Place Holder") | .id')
echo "Connector ID: $REST_CONN_ID"

export LOG_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$REST_CONN_ID/sync" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.logId')
echo "Sync Log ID: $LOG_ID"
# Expected HTTP 202: { "started": true, "logId": "..." }
```

---

### Step B6 — Poll sync status

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$REST_CONN_ID/sync/$LOG_ID" \
  | jq '{status, records_synced, records_added, error_message}'
```

**Expected (after ~2–3 seconds):**
```json
{
  "status": "success",
  "records_synced": 100,
  "records_added": 100,
  "error_message": null
}
```

> 🖥️ **On UI:** Connector card shows `connected` badge, `100 records`

---

### Step B7 — Verify schema auto-discovered

> 🖱️ **Action:** Click **Data** tab in the project
> ✅ **Expected:** Table `posts` appears with columns `userId`, `id`, `title`, `body`

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name=="posts") | {name, record_count, columns: [.columns[].name]}'
```

**Expected:**
```json
{
  "name": "posts",
  "record_count": 100,
  "columns": ["userId", "id", "title", "body"]
}
```

**Column type detection:**
| Column | Type | Reason |
|--------|------|--------|
| `userId` | `integer` | 1–10 integers |
| `id` | `integer` | 1–100 integers |
| `title` | `string` | Text |
| `body` | `string` | Multi-line text |

---

### Step B8 — Verify records

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=3" \
  | jq '.records[].data | {id, userId, title}'
```

**Expected:**
```json
{ "id": 1, "userId": 1, "title": "sunt aut facere repellat provident occaecati..." }
{ "id": 2, "userId": 1, "title": "qui est esse" }
{ "id": 3, "userId": 1, "title": "ea molestiae et quasi eas..." }
```

---

### Step B9 — Add a second endpoint (Users table)

> 🖱️ **Action:** Click **Configure** (⚙) on the connector card → click **+ Add endpoint**
> 🖱️ **Action:** Table name = `users` | Path = `/users`
> 🖱️ **Action:** Click **Save Config** → click **Sync Now**
> ✅ **Expected:** Data tab shows two tables: `posts` (100 records) + `users` (10 records)

```bash
# Update config to add users endpoint
curl -s -X PUT \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$REST_CONN_ID/config" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "baseUrl": "https://jsonplaceholder.typicode.com",
      "authType": "none",
      "endpoints": [
        { "name": "posts", "path": "/posts" },
        { "name": "users", "path": "/users" }
      ]
    }
  }' | jq .

# Trigger sync again
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$REST_CONN_ID/sync" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}' | jq .
```

---

### Step B10 — Verify sync idempotency (re-sync)

> 🖱️ **Action:** Click **Sync Now** again
> ✅ **Expected:** Record count stays at 100 posts + 10 users — no duplicates. Only changed records get updated.

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=1" \
  | jq '.total'
# Expected: 110 (not 220)
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| "Create Connection" button is greyed out | Base URL field is empty | Fill in the **Base URL** field (required for HTTP connector) |
| My connection doesn't appear in Sense | Not created on Connectors page yet | Go to `/connectors` → create the HTTP connection first (Part A above) |
| Sync stays `running` forever | Network timeout (30s) or AI service slow | Check API logs — sync runs async |
| `0 records` after sync | Config `endpoints` empty or wrong path | Click Configure ⚙, verify path is `/posts` not `posts` |
| `REST API returned 404` | Wrong path | Check the actual API URL in browser first |
| `dataKey` needed | API returns `{ "data": [...] }` not `[...]` | Set **Data key** = `data` when creating the connection OR in Configure modal |
| Connector shows `error` badge | Check `error_message` in connector card | GET connectors API to read error detail |

---

## Scenario 5: HTTP/Webhook Connector — Auth Methods (Bearer, API Key, Basic)

**Phase:** Connector Engine
**Status:** ✅ Implemented (UI flow updated 2026-03-26)
**Features:** Create credential + connection in one unified dialog; Bearer token, API Key header, Basic auth
**Time:** ~10 min
**Test APIs used:** `https://httpbin.org` (reflects headers/auth back in the response — no signup needed)

### How the UI Flow Works

The Connectors page uses a **two-resource model**:
- **Credential** — stores encrypted auth details (token, key, username/password)
- **Connection** (connector instance) — stores the endpoint URL and links to a credential

**Before this fix:** clicking "Add Credential" inside the connection dialog closed the dialog — losing all your typed data. You had to re-open and re-enter everything.

**After this fix:** the connection dialog has an inline **"Create new credential"** section. You fill in credential + endpoint fields together and click **Create Connection** — both are saved in a single step. No dialog switching needed.

### Architecture

| Layer | File | What it does |
|-------|------|--------------|
| Credential storage | `apps/api/src/services/connectors/credentials.ts` | AES-256-GCM encrypted storage in `gruveon_credentials` table |
| Connection storage | `apps/api/src/services/connectors/index.ts` | Instance config (base URL, path, data key) in `gruveon_connector_instances` |
| HTTP auth injection | `apps/api/src/services/connectors/http.ts` | Decrypts credential at execution time; injects Bearer/Basic/APIKey header |
| API routes | `apps/api/src/routes/connectors.ts` | `POST /v1/connectors/credentials`, `POST /v1/connectors/instances` |
| UI | `apps/web/src/app/(app)/connectors/page.tsx` | Unified dialog: inline credential creation + connection config |

**Test APIs — all free, no account required:**

| Auth Method | Test URL | Expected result |
|-------------|---------|-----------------|
| Bearer | `https://httpbin.org/bearer` | `{"authenticated": true, "token": "..."}` |
| API Key | `https://httpbin.org/headers` | `{"headers": {"X-My-Api-Key": "..."}}` |
| Basic | `https://httpbin.org/basic-auth/admin/secret123` | `{"authenticated": true, "user": "admin"}` |
| None | `https://httpbin.org/get` | Request details echoed back |

---

### Prerequisites

1. All services running: `pnpm run dev` from project root
2. Signed in at `http://localhost:3001`
3. Navigate to **Connectors** in the left sidebar → **Connections** tab

---

### Auth Method 1 — Bearer Token

**Real use case:** GitHub API, Stripe, internal APIs, any API that uses `Authorization: Bearer <token>`

#### Step 1 — Open the New Connection dialog

> 🖱️ Click **+ Add Connection** button (top-right of Connections tab)
> 🖱️ In the connector list, click **HTTP / Webhook**

The dialog title changes to **"Connect to HTTP / Webhook"**

#### Step 2 — Fill in Connection Name

> 🖱️ **Connection Name:** `Bearer Auth Test`

#### Step 3 — Set up authentication (inline — no dialog switching)

> 🖱️ Under **Authentication**, select **"Create new credential"** (radio button)

The inline credential form appears:

> 🖱️ **Credential Name:** `httpbin Bearer`
> 🖱️ **Authentication Type:** `Bearer Token`
> 🖱️ **Bearer Token:** `my-test-token-abc123`

#### Step 4 — Fill in API Endpoint

> 🖱️ **Base URL \*:** `https://httpbin.org`
> 🖱️ **Endpoint Path:** `/bearer`
> 🖱️ **Data Key:** *(leave blank — response is a single object)*

#### Step 5 — Create the Connection

> 🖱️ Click **Create Connection**

✅ **What happens automatically:**
1. Credential `"httpbin Bearer"` is created and encrypted in `gruveon_credentials`
2. Connection `"Bearer Auth Test"` is created in `gruveon_connector_instances` linked to the new credential
3. Dialog closes, new connection appears in the Connections list

#### Step 6 — Verify via API

```bash
# Get your auth token first (sign in and copy from browser devtools → localStorage → token)
export TOKEN="your-jwt-token-here"

# List credentials — confirm "httpbin Bearer" was created
curl -s http://localhost:4001/v1/connectors/credentials \
  -H "Authorization: Bearer $TOKEN" | jq '.credentials[] | {id, name, connectorId, authType}'

# List instances — confirm "Bearer Auth Test" was created
curl -s http://localhost:4001/v1/connectors/instances \
  -H "Authorization: Bearer $TOKEN" | jq '.instances[] | {id, name, connectorId, config}'
```

**Expected credentials output:**
```json
{
  "id": "abc123...",
  "name": "httpbin Bearer",
  "connectorId": "http",
  "authType": "none"
}
```
> ⚠️ Note: `authType` stored on the credential record may show `"none"` (the connector-level default) — the actual auth type is encoded inside the encrypted `data` field as `credFields.authType = "bearer"`. The token is securely stored encrypted.

#### Step 7 — Test the connection (execute an action)

```bash
# Get the instance ID from the list above
export INSTANCE_ID="your-instance-id-here"

# Execute the http_request action
curl -s -X POST \
  "http://localhost:4001/v1/connectors/instances/$INSTANCE_ID/execute" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "actionId": "http_request",
    "inputs": {
      "url": "https://httpbin.org/bearer",
      "method": "GET"
    }
  }' | jq '{statusCode, body}'
```

**Expected:**
```json
{
  "statusCode": 200,
  "body": {
    "authenticated": true,
    "token": "my-test-token-abc123"
  }
}
```

> ✅ `"authenticated": true` confirms the Bearer token was injected correctly by the connector.

---

### Auth Method 2 — API Key Header

**Real use case:** OpenWeatherMap, NewsAPI, custom internal APIs using a custom header

#### Step 1 — Add Connection (HTTP / Webhook)

> 🖱️ Click **+ Add Connection** → select **HTTP / Webhook**

#### Step 2 — Fill in form (all in one dialog)

> 🖱️ **Connection Name:** `API Key Test`
>
> Under **Authentication** → select **"Create new credential"**:
> - **Credential Name:** `httpbin API Key`
> - **Authentication Type:** `API Key`
> - **API Key Header:** `X-My-Api-Key`
> - **API Key:** `supersecret-key-999`
>
> Under **API Endpoint (for Sense data sync)**:
> - **Base URL \*:** `https://httpbin.org`
> - **Endpoint Path:** `/headers`
> - **Data Key:** `headers`

#### Step 3 — Click Create Connection

✅ Both credential and connection are saved in one step.

#### Step 4 — Execute to verify

```bash
curl -s -X POST \
  "http://localhost:4001/v1/connectors/instances/$INSTANCE_ID/execute" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "actionId": "http_request",
    "inputs": {
      "url": "https://httpbin.org/headers",
      "method": "GET"
    }
  }' | jq '.body.headers | {"X-My-Api-Key"}'
```

**Expected:**
```json
{
  "X-My-Api-Key": "supersecret-key-999"
}
```

> ✅ The custom header was sent correctly — confirming API key injection works.

---

### Auth Method 3 — Basic Auth (username:password)

**Real use case:** Legacy REST APIs, internal admin endpoints

#### Step 1 — Add Connection

> 🖱️ Click **+ Add Connection** → select **HTTP / Webhook**

#### Step 2 — Fill in form

> 🖱️ **Connection Name:** `Basic Auth Test`
>
> Under **Authentication** → select **"Create new credential"**:
> - **Credential Name:** `httpbin Basic`
> - **Authentication Type:** `Basic Auth`
> - **Username:** `admin`
> - **Password:** `secret123`
>
> Under **API Endpoint**:
> - **Base URL \*:** `https://httpbin.org`
> - **Endpoint Path:** `/basic-auth/admin/secret123`
> - **Data Key:** *(leave blank)*

> ⚠️ The httpbin path `/basic-auth/{user}/{pass}` validates that the Basic Auth credentials match. In real APIs, point to any protected endpoint.

#### Step 3 — Click Create Connection

✅ Credential and connection saved together.

#### Step 4 — Execute to verify

```bash
curl -s -X POST \
  "http://localhost:4001/v1/connectors/instances/$INSTANCE_ID/execute" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "actionId": "http_request",
    "inputs": {
      "url": "https://httpbin.org/basic-auth/admin/secret123",
      "method": "GET"
    }
  }' | jq '{statusCode, body}'
```

**Expected:**
```json
{
  "statusCode": 200,
  "body": {
    "authenticated": true,
    "user": "admin"
  }
}
```

---

### Auth Method 4 — No Authentication

For public APIs that don't require authentication.

> 🖱️ Add Connection → **Connection Name:** `Public API Test`
>
> Under **Authentication** → select **"Create new credential"**:
> - **Credential Name:** `httpbin No Auth`
> - **Authentication Type:** `No Authentication`
>
> Under **API Endpoint**:
> - **Base URL \*:** `https://jsonplaceholder.typicode.com`
> - **Endpoint Path:** `/posts`
> - **Data Key:** *(leave blank — response is a direct array)*

---

### Using an Existing Credential

If you already have a credential saved (from a previous connection), you can reuse it:

> 🖱️ Add Connection → select **HTTP / Webhook**
> 🖱️ Under **Authentication** → select **"Use existing credential"**
> 🖱️ Pick from the dropdown of saved HTTP credentials

> ℹ️ The **"Use existing credential"** radio is disabled (greyed out) if no HTTP credentials exist yet — it automatically switches to **"Create new credential"** mode in that case.

---

### Summary — All Auth Methods

| Method | Credential fields | Header injected at runtime |
|--------|------------------|---------------------------|
| No Auth | *(none)* | *(none)* |
| Bearer Token | `bearerToken` | `Authorization: Bearer <token>` |
| Basic Auth | `username`, `password` | `Authorization: Basic base64(user:pass)` |
| API Key | `apiKeyHeader`, `apiKey` | `<apiKeyHeader>: <apiKey>` |

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| **"Create Connection" button stays disabled** | Connection Name or Base URL missing | Both fields are required; credential name is also required in "Create new" mode |
| `HTTP 401` on Bearer execute | Wrong token value | Go to Credentials tab → delete credential → create new connection with correct token |
| `HTTP 401` on Basic execute | Wrong username/password or wrong httpbin path | Path must be `/basic-auth/<user>/<pass>` exactly on httpbin |
| API key not in response headers | Wrong header name | Header name is case-sensitive; `X-My-Api-Key` ≠ `x-my-api-key` on some APIs |
| `"Use existing credential"` is greyed out | No HTTP credentials exist yet | Expected — switches to "Create new credential" mode automatically |
| Connection saved but execute returns wrong data | `dataKey` mismatch | If API returns `{"data": [...]}`, set Data Key = `data`; for direct arrays leave blank |

---

## Scenario 6: Salesforce Connector

**Phase:** Connector Engine
**Status:** ✅ Implemented
**Features:** Reuse connected SF org, auto-discover all object schemas via Describe API, full SOQL extraction with pagination
**Prerequisites:** A Salesforce org connected at **Connectors** page (OAuth or API credentials)
**Time:** ~15 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Connector | `apps/api/src/services/sense/connectors/salesforce.ts` | `resolveCreds()` supports: A) direct `accessToken+instanceUrl`, B) `connectorInstanceId` → decrypt from `gruveon_credentials`, C) legacy `orgId` from `salesforce_orgs` |
| Schema discovery | `discoverSchema()` | Calls SF `/sobjects/` global describe → filter to target objects → per-object `/describe/` → maps all field types |
| Data extraction | `extractRecords()` | SOQL `SELECT <all fields> FROM <Object> ORDER BY Id LIMIT N OFFSET M` with cursor-based pagination |
| List orgs route | `GET /v1/sense/salesforce/orgs` | Returns all connected SF instances (both `gruveon_connector_instances` and `salesforce_orgs`) |
| Test connection route | `POST /v1/sense/salesforce/test-connection` | Validates credentials by describing the Account object |
| Frontend config UI | Project Overview → connector card → **Configure** button | Org dropdown, object list with presets, **🔌 Test Connection** button |

---

### Step 0 — Prerequisites: Connect a Salesforce Org

Before testing Sense SF connector, you must have an org connected:

> 🖥️ **Option A:** Go to **Connectors** page → click **+ Add Credential** → select `Salesforce` → complete OAuth flow
> 🖥️ **Option B:** If you already connected via the Orgs page (Settings → Salesforce), it's available in `salesforce_orgs`

Verify a connection exists:
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/salesforce/orgs" | jq '.orgs'
# Expected: [{ "id": "...", "name": "My Org", "source": "connector_instance" }]
```

---

### Step 1 — Create a Salesforce connector in Sense

**Via UI:**
> 🖥️ **On Screen:** Project → Overview tab → **+ Add Connector**
> 🖱️ **Action:** In the dialog → **My Connections** tab → select your Salesforce org from the list
> 🖱️ **Action:** Name = `Salesforce CRM` → click **Add Connector**
> ✅ **Expected:** Connector card appears with a **Configure** button

**Via API:**
```bash
export SF_CONN_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Salesforce CRM","connector_type":"salesforce","sync_frequency":"manual"}' \
  | jq -r '.connector.id')
echo $SF_CONN_ID
```

---

### Step 2 — Configure which objects to sync

> 🖥️ **On Screen:** Connector card shows **Configure** button
> 🖱️ **Action:** Click **Configure**
> 🖱️ **Action:** Select your Salesforce org from the **Salesforce Org** dropdown
> 🖱️ **Action:** Click preset **"CRM Core"** → fills `Account,Contact,Opportunity,Lead`
> 🖱️ **Action:** Click **🔌 Test Connection**
> ✅ **Expected:** Green banner — `✅ Connected — Account object has N fields`
> 🖱️ **Action:** Click **Save Config**

**Via API (directly):**
```bash
# Get your SF connector instance ID first
export SF_ORG_INSTANCE_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/salesforce/orgs" | jq -r '.orgs[0].id')

curl -s -X PUT \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$SF_CONN_ID/config" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"config\": {
      \"connectorInstanceId\": \"$SF_ORG_INSTANCE_ID\",
      \"objects\": [\"Account\", \"Contact\", \"Opportunity\", \"Lead\", \"Case\"]
    }
  }" | jq .
```

---

### Step 3 — Test connection (standalone)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/salesforce/test-connection" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"connectorInstanceId\": \"$SF_ORG_INSTANCE_ID\"}" | jq .
```

**Expected:**
```json
{
  "ok": true,
  "org": "<instance-id>",
  "tablesDiscovered": 1,
  "accountFields": 67,
  "sample": {
    "name": "Account",
    "columns": ["Id", "IsDeleted", "MasterRecordId", "Name", "Type"]
  }
}
```

---

### Step 4 — Trigger sync

> 🖱️ **Action:** Click **Sync Now** on the connector card
> ✅ **Expected:** Status → `syncing` → then `connected` with record count

```bash
export SF_LOG_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$SF_CONN_ID/sync" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.logId')
echo $SF_LOG_ID
```

Poll until complete (SF sync may take 30–60s for large orgs):
```bash
watch -n 3 "curl -s -H 'Authorization: Bearer $TOKEN' \
  'http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$SF_CONN_ID/sync/$SF_LOG_ID' \
  | jq '{status, records_synced, error_message}'"
```

---

### Step 5 — Verify schema auto-discovered

> 🖱️ **Action:** Click **Data** tab → **Tables** view
> ✅ **Expected:** Tables for each synced object — `Account`, `Contact`, `Opportunity`, etc.

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | {name, record_count, column_count: (.columns | length)}'
```

**Expected (example):**
```json
{ "name": "Account",      "record_count": 150, "column_count": 67 }
{ "name": "Contact",      "record_count": 480, "column_count": 82 }
{ "name": "Opportunity",  "record_count": 95,  "column_count": 61 }
{ "name": "Lead",         "record_count": 230, "column_count": 55 }
```

**Verify field types mapped from Salesforce types:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name=="Account") | .columns[] | select(.name=="AnnualRevenue" or .name=="Name" or .name=="CreatedDate") | {name, data_type}'
```

**Expected:**
```json
{ "name": "Name",          "data_type": "string" }
{ "name": "AnnualRevenue", "data_type": "number" }
{ "name": "CreatedDate",   "data_type": "date"   }
```

---

### Step 6 — Verify records extracted

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=3" \
  | jq '.records[].data | {Id, Name, Industry, AnnualRevenue}'
```

**Expected (example):**
```json
{ "Id": "0015g00000ABC123", "Name": "Acme Corp", "Industry": "Technology", "AnnualRevenue": 5000000 }
{ "Id": "0015g00000DEF456", "Name": "Beta Ltd",  "Industry": "Finance",    "AnnualRevenue": 12000000 }
```

---

### Step 7 — Verify pagination for large objects

For orgs with >500 records, the sync cursor-paginates automatically. Check the sync log:

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$SF_CONN_ID/sync/$SF_LOG_ID" \
  | jq '{status, records_synced, records_added, records_updated}'
```

---

### Config Reference

```json
{
  "connectorInstanceId": "<gruveon_connector_instances.id>",
  "objects": ["Account", "Contact", "Opportunity", "Lead", "Case", "Task", "Event"],
  "fieldMap": {
    "Account": ["Id", "Name", "Industry", "AnnualRevenue", "BillingCity", "OwnerId"],
    "Contact": ["Id", "FirstName", "LastName", "Email", "Phone", "AccountId"]
  }
}
```

> **`fieldMap`** is optional — when omitted, ALL fields are fetched (up to 100 per object). Use it to restrict columns for large objects.

### Object Name Reference

| UI Name | SF API Name | Notes |
|---------|------------|-------|
| Accounts | `Account` | Companies / organizations |
| Contacts | `Contact` | People linked to accounts |
| Opportunities | `Opportunity` | Deals in pipeline |
| Leads | `Lead` | Unqualified prospects |
| Cases | `Case` | Support tickets |
| Tasks | `Task` | Activities / to-dos |
| Events | `Event` | Calendar events |

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `No connected Salesforce orgs found` in UI | No SF connection created | Go to Connectors page → add Salesforce credential |
| `token expired — please reconnect` | OAuth access token expired | Re-authenticate the SF org in Connectors page |
| `connector instance not found` | Wrong connectorInstanceId | Run `GET /v1/sense/salesforce/orgs` to get correct ID |
| Object not appearing after sync | Object not queryable in org | Check `queryableNames` — some objects are restricted by profile |
| Sync takes very long | Large org with 10k+ records | Normal — uses SOQL OFFSET pagination; increase sync timeout if needed |
| Fields missing in records | fieldMap restricting them | Remove `fieldMap` from config to fetch all fields |

---

## Scenario 7: Schema Discovery — Column Types & AI Descriptions

**Phase:** AI Schema Intelligence
**Status:** ✅ Implemented
**Features:** Type detection, AI column descriptions via Python `/sense/analyze-schema`, Re-enrich button
**Time:** ~10 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Type detection | `apps/api/src/services/sense/connectors/csv.ts` — `detectType()` | Heuristic: if all non-null values parse as int → `integer`, float → `number`, ISO date → `date`, else `string` |
| AI enrichment (auto) | `apps/api/src/services/sense/schema-discovery.ts` — `enrichSchemaWithAI()` | Fires after every `runSchemaDiscovery()` call (fire-and-forget). Calls `POST http://localhost:8001/sense/analyze-schema` |
| AI enrichment (Python) | `apps/ai-service/app/api/sense_routes.py` — `/analyze-schema` | LLM-generated descriptions for tables + columns; falls back to heuristic if LLM unavailable |
| Re-enrich API | `apps/api/src/routes/sense.ts` — `POST /v1/sense/projects/:id/connectors/:connId/enrich-schema` | Manually triggers `enrichSchemaWithAI()` in background; responds immediately |
| UI | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` — `handleEnrichSchema()` | **AI Describe** button in schema card header; spins while enriching, then refreshes table list |
| Description display | Data tab → List view → schema table | `description` column shows AI text or `—` if not yet enriched |

---

### Step 0 — Prerequisites

Complete Scenario 2 first (upload `test_orders.csv`). Get auth token and set `PROJECT_ID`.

### Step 1 — Verify type auto-detection

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[0].columns[] | {name, data_type}'
```
> ✅ **Expected output:**
> ```json
> {"name": "customer_id",   "data_type": "string"}
> {"name": "order_date",    "data_type": "date"}
> {"name": "order_id",      "data_type": "string"}
> {"name": "quantity",      "data_type": "integer"}
> {"name": "status",        "data_type": "string"}
> {"name": "unit_price",    "data_type": "number"}
> ```
> ℹ️ Columns are returned in alphabetical order (SQLite `ORDER BY name`).

### Step 2 — Verify description column in UI (auto-enrichment)

> 🖥️ **On Screen:** Project detail → **Data** tab → **List** view
> 🖱️ **Action:** Select `test_orders` in the left table sidebar
> ✅ **Expected:** Schema table shows a **Description** column
> - If AI Service is running and LLM is configured: descriptions like `"Unique identifier for the order"`, `"Date the order was placed"`, etc.
> - If LLM not configured or AI Service is down: descriptions show `—` (auto-enrichment silently skipped, heuristic fallback returns capitalized column name in the description field)

### Step 3 — Manually re-trigger AI enrichment

> 🖥️ **On Screen:** Schema card header for `test_orders`
> 🖱️ **Action:** Click the **✨ AI Describe** button (top-right of the schema card)
> ✅ **Expected:** Button shows spinning indicator `Enriching…` for a moment, then descriptions populate

```bash
# Same action via curl
CONNECTOR_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  | jq -r '.connectors[0].id')

curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/enrich-schema" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```
> ✅ **Expected:** `{"ok":true,"message":"AI schema enrichment started"}`
> ℹ️ The route responds immediately — enrichment runs in the background.

### Step 4 — Verify descriptions persisted

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[0].columns[] | {name, description}'
```
> ✅ **Expected:** `description` field is non-null for columns that were enriched.

### Step 5 — Verify non-blocking upload (fire-and-forget)

> 🖱️ **Action:** Upload a new CSV → immediately switch to **Data** tab
> ✅ **Expected:** Schema visible instantly; descriptions may show `—` initially then update after AI runs in the background

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| All descriptions show `—` | AI Service not running | Start AI service: `cd apps/ai-service && uvicorn app.main:app --port 8001` |
| Descriptions show `—` but AI Service running | LLM not configured | Add OpenAI key in Settings → LLM Connector — heuristic fallback returns capitalized names without persisting |
| `quantity` typed as `string` not `integer` | CSV has empty/mixed cells | Check CSV for blank rows or non-numeric values in that column |
| `order_date` typed as `string` not `date` | Date format not ISO-8601 | CSV dates must be `YYYY-MM-DD` or `YYYY-MM-DDTHH:MM:SS` for auto-detection |
| Re-enrich button missing | Old page.tsx without the button | Pull latest — button added in `handleEnrichSchema()` update |

---

## Scenario 8: Relationship Detection — Heuristic FK

**Phase:** AI Schema Intelligence
**Status:** ✅ Implemented
**Features:** `_id` suffix matching, prefix-stripped table lookup, plural/singular resolution, FK badges, synchronous response
**Requires:** Both `test_orders.csv` and `test_customers.csv` uploaded (Scenario 2)
**Time:** ~5 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Heuristic engine | `apps/api/src/services/sense/relationship-detector.ts` — `detectRelationshipsHeuristic()` | For every column ending in `_id`: strips suffix → looks up table by exact name, singular, plural, and each underscore-split suffix (e.g. `customer` from `test_customers`) |
| AI engine | same file — `detectRelationshipsAI()` | Calls Python `/sense/detect-relationships`; fires in background after heuristic finishes |
| API route | `apps/api/src/routes/sense.ts` — `POST /v1/sense/projects/:id/detect-relationships` | Runs heuristic **synchronously** (returns real counts + all relationships), AI fires in background |
| Re-detect button | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | Shows "Detecting…" spinner, updates `relationships` and `tables` state immediately from the response — no setTimeout needed |
| FK badge in UI | Data tab → List view → schema table, Flags column | `FK → test_customers` badge on `customer_id` row |

**Heuristic algorithm for `customer_id` → `test_customers`:**
```
column name: "customer_id"
  strip _id → base: "customer"
  tableMap lookup candidates:
    "customer"         → no direct match
    "customers"        → no direct match
    suffix "customers" (from "test_customers".split("_")[1]) → HIT → test_customers.id
  target PK: test_customers.customer_id (marked as PK)
  result: INSERT sense_relationships (from_column=customer_id, to_table=test_customers, confidence=0.9, source=heuristic)
```

---

### Step 0 — Prerequisites

```bash
# Must have both tables synced first
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '[.tables[].name]'
# Must include: ["test_customers", "test_orders"]
```

### Step 1 — Trigger detection via UI

> 🖥️ **On Screen:** Project detail → **Overview** tab → scroll to **Detected Relationships** card
> 🖱️ **Action:** Click **Re-detect** button
> ✅ **Expected:**
> - Button immediately shows spinning `Detecting…` label
> - After 1–2 seconds: button stops spinning, relationship count badge changes from `0` to `1` (or more)
> - Relationship row appears: `test_orders .customer_id → test_customers .customer_id  90% · heuristic`

> ℹ️ The card is only shown when there are ≥ 2 tables in the project. If you don't see it, ensure both CSVs are uploaded.

### Step 2 — Trigger detection via curl

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/detect-relationships" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

> ✅ **Expected response:**
> ```json
> {
>   "ok": true,
>   "created": 1,
>   "relationships": [
>     {
>       "id": "...",
>       "from_table_name": "test_orders",
>       "from_column_name": "customer_id",
>       "to_table_name": "test_customers",
>       "to_column_name": "customer_id",
>       "confidence": 0.9,
>       "source": "heuristic"
>     }
>   ]
> }
> ```
> ℹ️ `"created": 0` on a second run is normal — duplicate check prevents re-inserting existing relationships.

### Step 3 — Verify FK column flag in DB

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name == "test_orders") | .columns[] | select(.is_foreign_key == 1) | {name, is_foreign_key, is_primary_key}'
```

> ✅ **Expected:**
> ```json
> {"name": "customer_id", "is_foreign_key": 1, "is_primary_key": 0}
> ```

### Step 4 — Verify FK badge in Data tab UI

> 🖥️ **On Screen:** Project detail → **Data** tab → **List** view
> 🖱️ **Action:** Select `test_orders` in the left table sidebar
> ✅ **Expected:** `customer_id` row in the schema table shows a blue **FK → test_customers** badge in the Flags column

### Step 5 — Verify all relationships list

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/relationships" | jq .
```

> ✅ **Expected:** `{"relationships": [{ "from_table_name": "test_orders", "from_column_name": "customer_id", "to_table_name": "test_customers", ... }]}`

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `"created": 0` on first run | Both CSVs not yet uploaded | Upload `test_customers.csv` — the `customer_id` PK column must exist in the target table |
| `"created": 0` on re-run | Relationship already detected (idempotent) | Expected — the duplicate check skips already-existing relationships |
| FK badge missing in Data tab | Tables data not refreshed after detection | The Re-detect button now auto-refreshes tables; if using curl, reload the page |
| Relationships card not visible on Overview | Only 1 table in project | Card only shows when `tables ≥ 2 OR relationships ≥ 1`; upload the second CSV |
| `customer_id` not detected as FK | `customer_id` marked as PK in `test_customers` (already a PK, skip logic) | Correct — the FK detector skips columns that are PKs in their own table; the detection targets `test_orders.customer_id` which is not a PK there |
| `order_id` not detected as FK | No table named `order` or `orders` exists | Correct — heuristic only matches when a table with the base name exists in the project |

---

## Scenario 9: Relationship Detection — Manual Add & Delete

**Phase:** AI Schema Intelligence
**Status:** ✅ Implemented
**Features:** Manual relationship add (by name or ID), delete with FK flag cleanup, UI dialog + delete button
**Requires:** At least 2 tables synced in the project
**Time:** ~5 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| POST route | `apps/api/src/routes/sense.ts` — `POST /v1/sense/projects/:id/relationships` | Accepts `from_table_name + from_column_name + to_table_name + to_column_name` (human-readable) **or** raw UUIDs — auto-resolves names to IDs; marks from_column as `is_foreign_key = 1`; returns enriched relationship with all names |
| DELETE route | same file — `DELETE /v1/sense/projects/:id/relationships/:rid` | Deletes relationship; clears `is_foreign_key = 0` on from_column **only** if no other relationships still use it (safe multi-relationship columns) |
| Add UI | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` — **Add Relationship** dialog | Dropdowns for From table → From column (FK side) and To table → To column (PK side); live preview of the relationship arrow; calls `handleAddRelationship()` |
| Delete UI | Same file — per-row delete button | Hover-reveal `×` button on each relationship row; calls `handleDeleteRelationship(relId)`; refreshes tables immediately so FK badges update |
| FK badge refresh | After both add and delete | `setTables()` updated via `GET /v1/sense/projects/:id/tables` so Data tab FK badges are always in sync |

---

### Step 0 — Prerequisites

```bash
# Must have at least 2 tables; use test_orders + test_customers from Scenario 2
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '[.tables[].name]'
# Expected: ["test_customers", "test_orders"]
```

---

### Step 1 — Add a relationship via UI

> 🖥️ **On Screen:** Project detail → **Overview** tab → **Detected Relationships** card
> 🖱️ **Action:** Click **+ Add** button (next to Re-detect)
> ✅ **Expected:** "Add Relationship Manually" dialog opens with two columns of dropdowns

> 🖱️ **From (FK side):**
> - Table → `test_orders`
> - Column → `product`
>
> 🖱️ **To (PK side):**
> - Table → `test_customers`
> - Column → `name`
>
> ✅ **Live preview** appears at the bottom of the dialog:
> `test_orders.product → test_customers.name`
>
> 🖱️ **Action:** Click **Add Relationship**
> ✅ **Expected:** Dialog closes, new row appears in the list:
> `test_orders .product → test_customers .name  100% · manual`

---

### Step 2 — Add a relationship via curl (by name — no UUIDs needed)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/relationships" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "from_table_name": "test_orders",
    "from_column_name": "product",
    "to_table_name": "test_customers",
    "to_column_name": "name",
    "confidence": 0.75
  }' | jq .
```

**Expected response:**
```json
{
  "ok": true,
  "relationship": {
    "id": "...",
    "from_table_name": "test_orders",
    "from_column_name": "product",
    "to_table_name": "test_customers",
    "to_column_name": "name",
    "confidence": 0.75,
    "source": "manual"
  }
}
```

> ℹ️ If the table or column name is not found, the route returns `404` with a descriptive error.

---

### Step 3 — Verify FK badge appeared in Data tab

> 🖥️ **On Screen:** Data tab → List view → select `test_orders`
> ✅ **Expected:** `product` column now shows a blue **FK → test_customers** badge in the Flags column

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name=="test_orders") | .columns[] | select(.name=="product") | {name, is_foreign_key}'
# Expected: { "name": "product", "is_foreign_key": 1 }
```

---

### Step 4 — Get the relationship ID for deletion

```bash
export REL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/relationships" \
  | jq -r '.relationships[] | select(.from_column_name=="product") | .id')
echo $REL_ID
```

---

### Step 5 — Delete relationship via UI

> 🖥️ **On Screen:** Overview tab → Relationships card
> 🖱️ **Action:** Hover over the `test_orders.product → test_customers.name` row
> ✅ **Expected:** A `×` (trash) icon appears on the right side of the row
> 🖱️ **Action:** Click the `×` icon
> ✅ **Expected:** Row disappears immediately; badge count decreases by 1

---

### Step 6 — Delete relationship via curl

```bash
curl -s -X DELETE \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/relationships/$REL_ID" \
  -H "Authorization: Bearer $TOKEN" | jq .
# Expected: {"ok": true}
```

---

### Step 7 — Verify FK flag cleared on from_column

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name=="test_orders") | .columns[] | select(.name=="product") | {name, is_foreign_key}'
# Expected: { "name": "product", "is_foreign_key": 0 }
```

> ℹ️ **Multi-relationship safety:** If `product` also had a *second* relationship to another table, `is_foreign_key` stays `1` — the flag is only cleared when **no** relationships remain from that column.

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `"Table 'test_orders' not found"` | Wrong table name or project mismatch | Check `GET /v1/sense/projects/$PROJECT_ID/tables` for exact names |
| `"Column 'product' not found in source table"` | Column doesn't exist or wrong case | Column names are case-sensitive; check exact name from tables list |
| Delete button not visible | Hover state only | Move mouse over the relationship row — button is hidden until hover |
| FK badge not clearing after delete | Another relationship still uses that column | Intentional — the flag is preserved as long as any relationship exists from that column |
| Add dialog dropdowns empty | No tables synced yet | Upload CSV or sync a connector first |
| `is_foreign_key` stays 1 after delete | Race condition | Reload the page to force a fresh `GET /tables` fetch |

---

## Scenario 10: Vector Indexing — Trigger & Progress Bar

**Phase:** AI Schema Intelligence
**Status:** ✅ Implemented
**Features:** Qdrant collection creation, batch embedding, real-time progress bar with polling, collection name display
**Prerequisites:** Qdrant running at `http://localhost:6333`, vector connector configured in Settings → Vector Connector
**Time:** ~10 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Indexer | `apps/api/src/services/sense/vector-indexer.ts` — `indexProjectRecords()` | Batches un-indexed `sense_records` (100/batch), builds text from column labels + values, calls `getEmbeddings()` (AI service), upserts to Qdrant, marks `vector_indexed = 1` |
| Collection naming | `senseCollectionName(projectId)` | `sense_` + first 12 chars of project UUID (dashes stripped), e.g. `sense_550e8400e29b` |
| POST trigger | `apps/api/src/routes/sense.ts` — `POST /v1/sense/projects/:id/index` | Fires `indexProjectRecords()` in background; immediately returns `{started: true, total, indexed, pending, collectionName}` so UI knows the baseline |
| Status poll | `GET /v1/sense/projects/:id/index/status` | Returns `{total, indexed, pending, collectionName}` from `sense_records.vector_indexed` counts |
| UI handler | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` — `handleIndexNow()` | Triggers POST, then polls GET every 2 s until `pending === 0` (max 60 polls = 2 min) |
| Progress bar | Vector Index card in Overview tab | Turns amber + pulses while indexing; green "✓ All records indexed" when done; collection name shown in monospace |

**Text built for each record (for semantic search quality):**
```
Table: test_orders — Sales order data
order_id: ORD-001
customer_id: CUST-101
product: Laptop
quantity: 1
unit_price: 1299.99
status: shipped
order_date: 2024-01-15
```

---

### Step 0 — Prerequisites: configure Vector Connector

> 🖥️ **On Screen:** `http://localhost:3001/settings`
> 🖱️ **Action:** Click **Vector Connector** → **+ Add** → URL = `http://localhost:6333` → Save
> ✅ **Expected:** Vector connector saved

Verify Qdrant is running:
```bash
curl -s http://localhost:6333/healthz && echo "Qdrant OK"
```

---

### Step 1 — Trigger indexing via UI

> 🖥️ **On Screen:** Project detail → **Overview** tab → scroll to **Vector Index** card
> ℹ️ The card shows even if `pending > 0` (before indexing) — it now always renders once records exist
> 🖱️ **Action:** Click **Index Now** button
> ✅ **Expected:**
> - Button immediately shows spinning `Indexing…`
> - Header shows pulsing amber `indexing…` label
> - Progress bar turns **amber** and starts filling
> - Counter updates every 2 s: e.g. `8 / 13 (61%)`
> - When complete: bar turns **green**, counter shows `13 / 13 (100%)`, label changes to `✓ All records indexed`

---

### Step 2 — Trigger indexing via curl

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

**Expected response (immediately):**
```json
{
  "started": true,
  "total": 13,
  "indexed": 0,
  "pending": 13,
  "collectionName": "sense_550e8400e29b"
}
```

> ℹ️ Indexing happens in the background. The response shows the baseline counts *before* indexing starts. Poll the status endpoint to track progress.

---

### Step 3 — Poll status until complete

```bash
# One-liner: poll every 2 s until pending = 0
while true; do
  STATUS=$(curl -s -H "Authorization: Bearer $TOKEN" \
    "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index/status")
  echo $STATUS | jq '{indexed, total, pending}'
  [ "$(echo $STATUS | jq '.pending')" = "0" ] && break
  sleep 2
done
```

**Expected final state:**
```json
{
  "indexed": 13,
  "total": 13,
  "pending": 0,
  "collectionName": "sense_550e8400e29b"
}
```

---

### Step 4 — Verify Qdrant collection created

```bash
# Get collection name from status endpoint
COLL=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index/status" \
  | jq -r '.collectionName')
echo "Collection: $COLL"

# Verify points exist in Qdrant
curl -s "http://localhost:6333/collections/$COLL" \
  | jq '{vectors_count: .result.vectors_count, status: .result.status}'
```

**Expected:**
```json
{
  "vectors_count": 13,
  "status": "green"
}
```

---

### Step 5 — Verify pending count clears on re-index (idempotent)

```bash
# Trigger again — already-indexed records are skipped (vector_indexed = 1)
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{started, indexed, pending}'
# Expected: { "started": true, "indexed": 13, "pending": 0 }
# pending is already 0 — indexer exits immediately with 0 new records
```

---

### Step 6 — Upload new CSV and verify pending increases

```bash
# Add a new connector + upload new CSV (e.g. test_products.csv)
NEW_CONN=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Products","connector_type":"csv","sync_frequency":"manual"}' \
  | jq -r '.connector.id')

curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$NEW_CONN/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@apps/web/public/sense-samples/test_products.csv" | jq '{records}'

# Check status — pending should increase
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index/status" \
  | jq '{indexed, total, pending}'
# Expected: { "indexed": 13, "total": 18, "pending": 5 }
# UI: ⚠ 5 records pending — click Index Now to embed them
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `"skipped": "No vector connector configured"` | No vector connector added in Settings | Go to Settings → Vector Connector → add Qdrant URL `http://localhost:6333` |
| `"skipped": "Qdrant not reachable: ..."` | Qdrant not running | Start Qdrant: `docker run -p 6333:6333 qdrant/qdrant` |
| Progress bar stays at 0% | AI Service not running (embedding fails) | Start AI service: `cd apps/ai-service && uvicorn app.main:app --port 8001` |
| Progress bar fills then resets | LLM returns wrong embedding shape | Check `vectorSize` matches your embedding model (default 1536 for OpenAI text-embedding-ada-002) |
| `pending` never reaches 0 after polling | Batch embedding error (no LLM key) | Check API logs — error is `[Sense] Embedding failed for batch` |
| `vectors_count` in Qdrant < `indexed` count in DB | Upsert failed silently | Qdrant logs show the error; check Qdrant is accepting writes |
| Vector Index card not visible | `indexStatus` is null | The card shows as soon as `indexStatus` is non-null (loaded on page init) — refresh the page |

---

## Scenario 11: Sync Scheduler — Frequency Settings

**Phase:** Sync Engine
**Status:** ✅
**Features:** `computeNextSync`, frequency PATCH, `next_sync_at` field, inline select dropdown UI
**Time:** ~5 min

### Implementation Notes

| Component | Location | What it does |
|-----------|----------|--------------|
| `PATCH /v1/sense/projects/:id/connectors/:connId/frequency` | `apps/api/src/routes/sense.ts` | Accepts `sync_frequency` or `frequency`; validates against allowed values; calls `computeNextSync()`; returns `{ok, sync_frequency, next_sync_at, connector}` |
| `computeNextSync(freq)` | `apps/api/src/services/sense/sync-queue.ts` | Maps `'15min'→+15m`, `'hourly'→+1h`, `'daily'→+24h`, `'weekly'→+7d`, `'manual'→null` |
| `startSenseSyncScheduler()` | `apps/api/src/services/sense/sync-queue.ts` | Polls every 60 s; enqueues connectors with `next_sync_at <= now` via BullMQ (fallback: direct run) |
| Frequency select UI | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | Inline `<select>` replaces static Badge; calls `handleFrequencyChange()` on change |
| Next sync display | same page | Shows "Next: Mar 22, 2026 15:30" under connector name when not `manual` |

---

### How to Test in the UI

1. Open the **Overview** tab of any project that has at least one connector.
2. On each connector card, find the **frequency select dropdown** in the right-hand info row (previously showed as a static badge, e.g., `manual`).
3. Click the dropdown and choose **Every 15 minutes** — the dropdown updates immediately (optimistic update).
4. Wait ~1 second for the API response. Under the connector name you should now see a **"Next: ..."** timestamp showing when the next auto-sync will fire.
5. Change to **Hourly** — the timestamp shifts to ~1 hour from now.
6. Change to **Daily** — timestamp shifts to ~24 hours from now.
7. Change back to **Manual only** — the "Next: ..." line disappears.
8. Refresh the page — the dropdown retains the saved frequency (it's persisted in DB).

---

### How to Test via curl

#### Step 1 — Set frequency to hourly

```bash
curl -s -X PATCH \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/frequency" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sync_frequency": "hourly"}' | jq '{ok, sync_frequency, next_sync_at}'
```

**Expected:**
```json
{
  "ok": true,
  "sync_frequency": "hourly",
  "next_sync_at": "2026-03-22T16:30:00.000Z"
}
```

#### Step 2 — Verify `next_sync_at` is set in connectors list

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  | jq '.connectors[] | {name, sync_frequency, next_sync_at}'
```

> ✅ **Expected:** `next_sync_at` is approximately 1 hour in the future

#### Step 3 — Test 15-minute frequency

```bash
curl -s -X PATCH \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/frequency" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sync_frequency": "15min"}' | jq '{ok, sync_frequency, next_sync_at}'
```

> ✅ **Expected:** `next_sync_at` is ~15 minutes from now

#### Step 4 — Reset to manual (clears `next_sync_at`)

```bash
curl -s -X PATCH \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/frequency" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sync_frequency": "manual"}' | jq '{ok, sync_frequency, next_sync_at}'
```

**Expected:**
```json
{
  "ok": true,
  "sync_frequency": "manual",
  "next_sync_at": null
}
```

#### Step 5 — Validate error on bad frequency

```bash
curl -s -X PATCH \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/frequency" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sync_frequency": "every_second"}' | jq .
```

**Expected:**
```json
{
  "error": "Invalid frequency. Must be one of: manual, 15min, hourly, daily, weekly"
}
```
HTTP status 400.

---

### Frequency → `next_sync_at` Reference Table

| Frequency value | Dropdown label | Expected `next_sync_at` offset |
|-----------------|---------------|-------------------------------|
| `manual`        | Manual only   | `null` — no auto-sync |
| `15min`         | Every 15 minutes | ~15 minutes from now |
| `hourly`        | Hourly        | ~1 hour from now |
| `daily`         | Daily         | ~24 hours from now |
| `weekly`        | Weekly        | ~7 days from now |

---

### Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| Dropdown change doesn't stick on refresh | `PATCH` returning 401 | Check `TOKEN` is valid |
| `next_sync_at` is `null` after setting hourly | `computeNextSync()` not imported in route | Verify `sync-queue.ts` export and route import |
| "Next: ..." not showing in UI | `next_sync_at` not in connector list response | Confirm `SELECT ... next_sync_at` in connectors query |
| Scheduler not firing | Redis not running or scheduler not started | Check `startSenseSyncScheduler()` is called in `main.ts` |

---

## Scenario 12: BullMQ Queue Sync — Async Dispatch & Polling

**Phase:** Sync Engine
**Status:** ✅
**Features:** `POST /sync/queue`, `GET /sync/latest`, `GET /sense/system/queue-status`, BullMQ job dispatch, Redis fallback
**Time:** ~10 min

### Implementation Notes

| Component | Location | What it does |
|-----------|----------|--------------|
| `POST /sync/queue` | `apps/api/src/routes/sense.ts` | Creates a `pending` log entry, calls `enqueueSenseSync()` (BullMQ if Redis up, direct otherwise), returns `{ok, queued, logId, message}` |
| `GET /sync/:logId` | same file | Polls a single log entry by ID — statuses: `pending → running → success/error` |
| `GET /sync/latest` | same file | Returns the most recent sync log entry for a connector |
| `GET /sense/system/queue-status` | same file | Pings Redis; returns `{redisConnected, queueDepth, mode: 'bullmq'|'direct'}` |
| `SenseSyncJob.logId` | `apps/api/src/services/sense/sync-queue.ts` | Pre-created log ID travels with job so worker can update the same row |
| `runSenseSync()` | `apps/api/src/services/sense/sync-worker.ts` | Uses pre-created `logId` if provided (updates existing row), otherwise inserts new |
| Queue status badge | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | Green `Queue` badge (Redis up) or amber `Direct` badge next to Data Connectors heading |
| Sync button label | same file | Shows **"Queue Sync"** when Redis connected, **"Sync Now"** when direct; spinner shows **"Queued…"** → **"Running…"** |

---

### How to Test in the UI

1. Open any project's **Overview** tab.
2. Next to the **Data Connectors** heading, look for the queue mode badge:
   - 🟢 **Queue** — Redis is up; BullMQ will dispatch the sync job
   - 🟡 **Direct** — Redis offline; sync runs in-process as a fallback
3. On a non-CSV connector card, the sync button reads **"Queue Sync"** (Redis up) or **"Sync Now"** (Redis down).
4. Click the button — it changes to **"Queued…"** immediately (log entry created with `pending` status).
5. After BullMQ picks up the job (usually <1 s), the button changes to **"Running…"** (log status = `running`).
6. When the sync finishes, the button resets, `last_synced_at` updates, and the **Recent Syncs** timeline at the bottom refreshes with a new success entry.
7. To test the fallback path: stop Redis (`redis-cli shutdown`), reload the page — badge shows **Direct**. Click the button — sync starts immediately and completes inline (no queue hop).

---

### How to Test via curl

#### Step 1 — Check queue / Redis status

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/system/queue-status" | jq .
```

**Expected (Redis up):**
```json
{ "redisConnected": true, "queueDepth": 0, "mode": "bullmq" }
```

**Expected (Redis down):**
```json
{ "redisConnected": false, "queueDepth": 0, "mode": "direct" }
```

#### Step 2 — Queue a sync job

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/queue" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

**Expected (Redis up):**
```json
{
  "ok": true,
  "queued": true,
  "logId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "message": "Sync queued via BullMQ"
}
```

**Expected (Redis down / fallback):**
```json
{
  "ok": true,
  "queued": true,
  "logId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "message": "Sync started (Redis unavailable — running directly)"
}
```

Save the returned `logId`:
```bash
LOG_ID="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

#### Step 3 — Poll status using logId

```bash
# Poll every 2.5 s until status is no longer pending/running
for i in {1..20}; do
  STATUS=$(curl -s -H "Authorization: Bearer $TOKEN" \
    "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/$LOG_ID" \
    | jq -r '.log.status')
  echo "[attempt $i] status: $STATUS"
  [ "$STATUS" = "success" ] || [ "$STATUS" = "error" ] && break
  sleep 2.5
done
```

**Expected progression:** `pending` → `running` → `success`

#### Step 4 — Verify via /sync/latest

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/latest" \
  | jq '.log | {id, status, records_added, started_at, finished_at}'
```

**Expected:**
```json
{
  "id": "xxxxxxxx-...",
  "status": "success",
  "records_added": 5,
  "started_at": "2026-03-22T15:30:00",
  "finished_at": "2026-03-22T15:30:04"
}
```

#### Step 5 — Redis fallback test

```bash
# 1. Stop Redis
redis-cli shutdown

# 2. Queue a sync — should fall back to direct execution
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/queue" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}' | jq '{queued, message}'
# Expected: {"queued": true, "message": "Sync started (Redis unavailable — running directly)"}

# 3. Queue status should show direct mode
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/system/queue-status" | jq '{redisConnected, mode}'
# Expected: {"redisConnected": false, "mode": "direct"}
```

---

### Status Lifecycle

| Status | Meaning |
|--------|---------|
| `pending` | Log entry created; job not yet picked up by worker |
| `running` | Worker has started schema discovery + extraction |
| `success` | All steps completed, `records_added` and `finished_at` set |
| `error` | Sync failed; `error_message` set on both log and connector |

---

### Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| `queued: true` but status stays `pending` forever | BullMQ worker not started | Check `startSenseSyncWorker()` in `main.ts` |
| Button shows "Sync Now" even with Redis running | `queue-status` fetch failed (auth/network) | Open DevTools → Network tab and check the `/queue-status` response |
| `logId` not returned by `/sync/queue` | Old API version cached | Hard-refresh (Ctrl+Shift+R) or restart API server |
| Fallback sync completes but log stays `pending` | Worker used wrong logId format | Check `runSenseSync` `logId` handling in sync-worker.ts |

---

## Scenario 13: Sync History — Timeline & Status Icons

**Phase:** Sync Engine
**Status:** ✅
**Features:** `GET /sync-log`, status icons (pending/running/success/error), duration, error expansion, connector filter, show-more
**Time:** ~5 min

### Implementation Notes

| Component | Location | What it does |
|-----------|----------|--------------|
| `GET /v1/sense/projects/:id/sync-log` | `apps/api/src/routes/sense.ts` | Returns last N log entries with `connector_name`, `connector_type`, and computed `duration_secs` (SQLite `julianday` diff) |
| `?connector_id=` query param | same | Filters log to a single connector |
| `?limit=N` query param | same | Max 100; default 20 |
| Sync History section | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | Shows at the bottom of Overview tab; always visible once any connector exists |
| Status icons | same | 🟢 `CheckCircle2` (success) · 🔵 `RefreshCw` spinning (running) · 🟡 `Clock` (pending/queued) · 🔴 `AlertCircle` (error) |
| Duration | same | Shows `Xs` beside record count after sync completes |
| Error expansion | same | Click any error row to expand full error message |
| Connector filter | same | Dropdown (visible when project has ≥2 connectors); re-fetches from API on change |
| Show more / less | same | Shows 5 entries by default; "Show N more" reveals all 20 |
| Refresh button | same | `↻` icon re-fetches log honouring current filter |

---

### How to Test in the UI

1. Open the **Overview** tab of any project that has at least one connector.
2. Scroll to the bottom — the **Sync History** section is always visible once a connector exists (shows "No syncs yet" if empty).
3. Click **Queue Sync** on a connector. Immediately, a new row appears at the top of the timeline:
   - 🟡 amber **Clock** icon — status `pending` (job queued, not yet picked up)
   - After ≤1 s: 🔵 spinning icon — status `running`
   - After sync completes: 🟢 `CheckCircle2` — status `success`, shows `+N records` and duration in seconds
4. Trigger a sync that fails (e.g., REST connector with wrong URL). The row shows 🔴 `AlertCircle`. **Click the row** — the full error message expands below it in a monospace box.
5. Click **↻ Refresh** (top-right of the section) to re-fetch the latest entries without reloading the page.
6. If the project has ≥2 connectors, use the **connector filter dropdown** to show only syncs for one connector. The list re-fetches from the API immediately.
7. If there are more than 5 entries, a **"▼ Show N more"** link appears below the list. Click it to reveal all entries, click **"▲ Show fewer"** to collapse.

---

### How to Test via curl

#### Step 1 — Trigger 3 syncs to build history

```bash
for i in 1 2 3; do
  curl -s -X POST \
    "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/queue" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{}' | jq '{ok, logId}'
  sleep 5
done
```

#### Step 2 — Fetch full sync history for the project

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/sync-log?limit=20" \
  | jq '.logs[] | {status, connector_name, records_added, duration_secs, started_at, finished_at}'
```

**Expected:**
```json
{ "status": "success", "connector_name": "My CSV", "records_added": 5, "duration_secs": 2.3, "started_at": "2026-03-23T10:00:00", "finished_at": "2026-03-23T10:00:02" }
{ "status": "success", "connector_name": "My CSV", "records_added": 0, "duration_secs": 1.8, "started_at": "2026-03-23T09:55:00", "finished_at": "2026-03-23T09:55:02" }
```

#### Step 3 — Filter by connector

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/sync-log?connector_id=$CONNECTOR_ID&limit=10" \
  | jq '.logs | length'
# Expected: only entries for that connector
```

#### Step 4 — Check duration for a specific run

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/sync-log?limit=1" \
  | jq '.logs[0] | {status, duration_secs}'
# Expected: {"status": "success", "duration_secs": 2.3}
```

#### Step 5 — Verify error entry has message

```bash
# After a failed sync:
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/sync-log?limit=5" \
  | jq '.logs[] | select(.status == "error") | {status, error_message, duration_secs}'
```

---

### Status Icon Reference

| Status | Icon | Colour | Meaning |
|--------|------|--------|---------|
| `pending` | Clock | 🟡 Amber | Job queued, not yet picked up by worker |
| `running` | RefreshCw (spinning) | 🔵 Blue | Worker actively running schema + extraction |
| `success` | CheckCircle2 | 🟢 Emerald | Completed successfully |
| `error` | AlertCircle | 🔴 Red | Failed — click row to expand error message |

---

### Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| History section not showing | No connectors added yet | Add a connector first |
| `duration_secs` is `null` | Sync still running or `finished_at` not set | Wait for sync to complete |
| Duration shows wrong value | SQLite timezone mismatch | Both timestamps are stored as `datetime('now')` (UTC) — should be consistent |
| Filter dropdown not visible | Only 1 connector in project | Dropdown is hidden when there's only one connector — correct behavior |
| Error row not expanding | No `error_message` in log | Only rows with a non-null `error_message` are clickable for expansion |

---

## Scenario 14: Auto Dashboard Generation — AI Layout

**Phase:** Auto Dashboard Generation
**Status:** ✅
**Features:** `POST /dashboards/generate`, Python `/sense/generate-dashboard`, `generateAutoDashboard()`, fallback dashboard, auto-generation on first sync
**Time:** ~10 min

### Implementation Notes

| Component | Location | What it does |
|-----------|----------|--------------|
| `POST /v1/sense/projects/:id/dashboards/generate` | `apps/api/src/routes/sense.ts` | Deletes existing default dashboard, picks best connector (active first), calls `generateAutoDashboard()`, returns `{ok, dashboardId, dashboard, componentCount}` |
| `generateAutoDashboard()` | `apps/api/src/services/sense/dashboard-generator.ts` | Loads tables + columns + relationships + 5 sample rows per table, calls Python AI, inserts dashboard + components |
| `POST /sense/generate-dashboard` | `apps/ai-service/app/api/sense_routes.py` | LLM prompt generates 8–12 components (KPI, chart, table, insight); `_fallback_dashboard()` used when no LLM |
| Auto-generation on first sync | `apps/api/src/services/sense/sync-worker.ts` | After first sync if no default dashboard exists, fires `generateAutoDashboard()` in background |
| Dashboards tab | `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` | "AI Generate" button always visible when connectors exist; violet progress banner during generation; emerald success banner with component count + direct link; "Regenerate" (✨) button on AI dashboard cards |
| Empty state CTA | same | When no dashboards + connectors exist: prominent "AI Generate Dashboard" + "Create Manually" buttons |

---

### How to Test in the UI

1. Open a project with **at least one synced connector** (records > 0).
2. Click the **Dashboards** tab.
3. If no dashboards exist, you see a prominent **"AI Generate Dashboard"** button in the empty state.
4. Click **AI Generate Dashboard** (or the **AI Generate** button in the top-right).
5. A **violet progress banner** appears: *"Generating AI dashboard… Analysing schema, relationships, and sample data."*
6. After 5–30 seconds (depends on LLM), the banner changes to an **emerald success banner**: *"[Dashboard Name] generated with N components"* — with an **Open** button.
7. The dashboard card grid also updates immediately. The new card shows:
   - An **✨ AI** badge instead of "Default"
   - Component count (e.g., "10 components")
   - Created date
8. Click **Open** or the **Open** button on the card → opens the dashboard viewer.
9. Verify the dashboard contains a **mix of component types** — KPI tiles, at least one chart, a table, and an AI insight.
10. Back on the Dashboards tab: on the AI dashboard card, click **✨** (sparkle icon) to **Regenerate** — it deletes the current layout and creates a fresh one.

#### Auto-generation on first sync
1. Create a **fresh project** with no dashboards.
2. Add a connector and run sync.
3. After sync completes, switch to the **Dashboards** tab — a dashboard appears automatically (auto-generated in the background by the sync worker).

---

### How to Test via curl

#### Step 1 — Trigger AI generation

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{ok, dashboardId, componentCount, name: .dashboard.name}'
```

**Expected:**
```json
{
  "ok": true,
  "dashboardId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "componentCount": 10,
  "name": "My Project Overview"
}
```

Save the ID:
```bash
DASHBOARD_ID="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

#### Step 2 — Inspect generated components

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID" \
  | jq '{
    name: .dashboard.name,
    description: .dashboard.description,
    total: (.components | length),
    types: [.components[].component_type]
  }'
```

**Expected:**
```json
{
  "name": "My Project Overview",
  "description": "Executive overview of ...",
  "total": 10,
  "types": ["kpi","kpi","kpi","kpi","chart_bar","chart_line","table","insight","divider","summary"]
}
```

#### Step 3 — Generate from a specific connector

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"connector_id\": \"$CONNECTOR_ID\"}" \
  | jq '{ok, dashboardId, componentCount}'
```

#### Step 4 — Verify re-generation deletes old dashboard

```bash
# List dashboards before
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards" | jq '.dashboards | length'

# Generate again
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/generate" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}' | jq '{ok, dashboardId}'

# List after — should still be same count (old default deleted, new one created)
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards" | jq '.dashboards | length'
```

#### Step 5 — Test fallback (no LLM configured)

```bash
# Unset OPENAI_API_KEY, then generate — should still produce a basic dashboard via _fallback_dashboard()
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/generate" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}' \
  | jq '{ok, componentCount}'
# Expected: {"ok": true, "componentCount": 2} (fallback: 1 KPI + 1 table)
```

---

### Component Type Reference

| Type | What it renders | Key config fields |
|------|----------------|-------------------|
| `kpi` | Single big number tile | `table_name`, `column`, `aggregation` (count/sum/avg/max/min) |
| `chart_bar` | Bar chart | `table_name`, `group_by`, `column`, `aggregation` |
| `chart_line` | Line/time-series chart | `table_name`, `date_col`, `column`, `aggregation` |
| `chart_pie` | Pie chart | `table_name`, `group_by`, `column`, `aggregation` |
| `chart_area` | Area chart | `table_name`, `date_col`, `column` |
| `table` | Data table | `table_name`, `limit` |
| `insight` | AI narrative text | `prompt` |
| `summary` | Summary paragraph | `prompt` |
| `divider` | Section separator | — |

---

### Troubleshooting

| Symptom | Likely cause | Fix |
|---------|-------------|-----|
| "No connector found" error | Project has no synced connectors | Run a sync on at least one connector first |
| "Dashboard generation failed" (500) | AI service down or no records | Check `apps/ai-service` is running; verify records exist |
| `componentCount: 2` (fallback) | No LLM key configured | Set `OPENAI_API_KEY` in `apps/ai-service/.env` |
| Violet banner shows indefinitely | API call hung | Check AI service logs; `/sense/generate-dashboard` has 60 s timeout |
| Auto-dashboard not created after first sync | sync-worker error | Check server logs for `[sense] auto-dashboard failed` |

---

## Scenario 15: Dashboard KPI Components — Aggregation Types

**Phase:** Auto Dashboard Generation
**Features:** `resolveKpi()`, count / sum / avg / max / min, prefix/suffix config, aggregation badge in UI
**Status:** ✅ Implemented
**Time:** ~10 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Backend resolver | `apps/api/src/services/sense/component-resolver.ts` — `resolveKpi()` |
| Aggregation types | `count` (default), `sum`, `avg`, `max`, `min` — all mapped via `aggFn()` |
| Formatted output | `sum`/`avg`: K/M suffix (e.g. `2.9K`, `1.2M`); others: `toLocaleString()` |
| Prefix/suffix | `config.prefix` / `config.suffix` prepended/appended to formatted value (e.g. `$`, `%`) |
| API response | `{ value, formatted, aggregation, column, prefix, suffix }` |
| UI — badge | Color-coded aggregation badge: COUNT=blue, SUM=green, AVG=violet, MAX=amber, MIN=rose |
| UI — column | Column name shown below value in small muted text |
| Route for testing | `POST /v1/sense/projects/:id/dashboards/:dashId/components` (already exists) |

---

### How to Test from the UI

#### Step 1 — Open a dashboard with KPI tiles

1. Navigate to **Sense** → open any project
2. Click **Dashboards** tab → open an AI-generated dashboard (or any dashboard with KPI components)
3. Locate the KPI tiles at the top of the dashboard grid

#### Step 2 — Observe aggregation badge on each KPI

> 🖥️ **On Screen:** Each KPI tile (top-right corner) shows a color-coded badge:
> - `COUNT` — blue badge
> - `SUM` — emerald/green badge
> - `AVG` — violet badge
> - `MAX` — amber badge
> - `MIN` — rose badge

> ✅ **Expected:** Badge is visible, color matches aggregation type, tile shows formatted value

#### Step 3 — Observe column name subtitle

> 🖥️ **On Screen:** Below the large numeric value, if the KPI is using a column (sum/avg/max/min), the column name is shown in small muted text
> ✅ **Expected:** e.g. `unit_price` or `amount` shown below `$2.9K`

#### Step 4 — Create manual KPI components via API, then refresh dashboard

Run the curl commands in Step 2 below to add 5 KPI components (one per aggregation type) to your dashboard, then reload the dashboard page to see all 5 tiles with their badges.

---

### Step 1 — Look up a KPI component ID from an existing dashboard

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID" \
  | jq '.components[] | select(.component_type == "kpi") | {id, title, config}'
```
> Copy one `id` as `COMP_ID`:
```bash
COMP_ID="paste-the-id-here"
```

---

### Step 2 — Fetch KPI data for all 5 aggregation types

**COUNT** — total record count (no column needed):
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$COMP_ID/data" \
  | jq '{value: .data.value, formatted: .data.formatted, aggregation: .data.aggregation}'
# Expected: {"value": 8, "formatted": "8", "aggregation": "count"}
```

**SUM** — create a new KPI component and fetch it:
```bash
SUM_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "kpi",
    "title": "Total Revenue",
    "config": {"table_name": "test_orders", "column": "unit_price", "aggregation": "sum", "prefix": "$"},
    "position_x": 0, "position_y": 20
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$SUM_COMP/data" \
  | jq '{value: .data.value, formatted: .data.formatted, aggregation: .data.aggregation}'
# Expected: {"value": 2907.5, "formatted": "$2.9K", "aggregation": "sum"}
```

**AVG** — average price:
```bash
AVG_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "kpi",
    "title": "Avg Order Value",
    "config": {"table_name": "test_orders", "column": "unit_price", "aggregation": "avg", "prefix": "$"},
    "position_x": 1, "position_y": 20
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$AVG_COMP/data" \
  | jq '.data'
# Expected: formatted like "$361.24"
```

**MAX** — highest price:
```bash
MAX_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "kpi",
    "title": "Max Order Value",
    "config": {"table_name": "test_orders", "column": "unit_price", "aggregation": "max"},
    "position_x": 2, "position_y": 20
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$MAX_COMP/data" \
  | jq '.data'
# Expected: value: 1299.99, aggregation: "max"
```

**MIN** — lowest price:
```bash
MIN_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "kpi",
    "title": "Min Order Value",
    "config": {"table_name": "test_orders", "column": "unit_price", "aggregation": "min"},
    "position_x": 3, "position_y": 20
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$MIN_COMP/data" \
  | jq '.data'
# Expected: value: 29.99, aggregation: "min"
```

---

### Step 3 — Reload dashboard and verify all 5 KPI tiles

1. Reload the dashboard page in the browser
2. The 5 newly added KPIs should appear in the top row (up to 4 per row, then wrap)
3. Each tile shows:
   - Color-coded aggregation badge (COUNT=blue, SUM=green, AVG=violet, MAX=amber, MIN=rose)
   - Formatted value with prefix/suffix where configured (e.g. `$2.9K`, `$361.24`)
   - Column name in small text below value (for non-count types)

---

### Step 4 — Verify K/M suffix formatting

| Aggregation | Input Value | Expected Display |
|-------------|-------------|-----------------|
| `count` | 8 | `8` |
| `sum` | 2907.50 | `$2.9K` (with `prefix: "$"`) |
| `sum` | 1500000 | `$1.5M` |
| `avg` | 361.25 | `$361.25` |
| `max` | 1299.99 | `1,300` (toLocaleString) |
| `min` | 29.99 | `30` (toLocaleString) |

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Badge not visible | Old `KpiTile` render with no `data.aggregation` field | API must return `aggregation` field — check `resolveKpi()` output |
| `formatted: "—"` | value is null/undefined | Check `table_name` matches exactly (case-sensitive in SQLite) |
| Prefix missing from display | `prefix` key not in config JSON | Ensure config sent as `{"prefix": "$", ...}` in POST body |
| KPI shows 0 for SUM/AVG | Column values are strings, not numeric | Ensure data was ingested as numbers, or use CAST in resolveKpi |
| Tile not appearing after POST | Dashboard page not refreshed | Hard-reload the browser page after creating components via API |

---

## Scenario 16: Dashboard Chart Components — All Four Types

**Phase:** Auto Dashboard Generation
**Features:** LineChart, BarChart, AreaChart, PieChart via recharts — chart-type badge, config subtitle, empty state
**Status:** ✅ Implemented
**Time:** ~15 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Frontend — chart cards | `apps/web/src/app/(app)/sense/projects/[id]/dashboards/[dashId]/page.tsx` |
| Chart types | `chart_line`, `chart_bar`, `chart_area`, `chart_pie` — all rendered by recharts |
| Chart type badge | Grey `LINE` / `BAR` / `AREA` / `PIE` badge top-right of every chart card |
| Config subtitle | `date_col`, `group_by`, `aggregation(column)` shown below chart title in muted text |
| Config parsing | `DashboardComponent` parses `comp.config` JSON → passes `meta: ChartMeta` to chart cards |
| Empty state | `<EmptyChart>` — shows "No data available" (never crashes) |
| Backend resolvers | `resolveTimeSeries()` for line/area; `resolveGroupedBar()` / `resolvePieDistribution()` for bar/pie |
| Time-series data shape | `[{ date: "YYYY-MM-DD", value: N }, ...]` — date bucketed, up to 90 points |
| Grouped data shape | `[{ label: "...", value: N }, ...]` — ordered DESC by value, up to 10 groups |

---

### How to Test from the UI

#### Step 1 — Open a dashboard with chart components

1. Go to **Sense** → open a project → **Dashboards** tab
2. Open an AI-generated dashboard (it should contain all 4 chart types)
3. Scroll down past the KPI row to see the charts

#### Step 2 — Identify each chart type by badge

> 🖥️ **On Screen:** Each chart card has a small grey badge in the top-right corner:
> - `LINE` — line chart (time series)
> - `BAR` — bar chart (grouped by category)
> - `AREA` — area chart with gradient fill
> - `PIE` — pie chart with colored slices

> ✅ **Expected:** Badge is visible on every chart card

#### Step 3 — Verify config subtitle

> 🖥️ **On Screen:** Below the chart title, in very small muted text:
> - Line / Area chart: e.g. `date: order_date · count(amount)`
> - Bar chart: e.g. `group: status`
> - Pie chart: e.g. `group: category`

> ✅ **Expected:** Subtitle matches the config stored for that component

#### Step 4 — Verify interactive tooltips

> 🖥️ **Action:** Hover over data points on Line / Area / Bar charts
> ✅ **Expected:** Tooltip appears showing the exact value at that point/bar

#### Step 5 — Verify Pie chart labels and legend

> 🖥️ **On Screen:** Pie chart card
> ✅ **Expected:** Each slice has a label showing `category 42%`
> ✅ **Expected:** Legend with color swatches at the bottom
> ✅ **Expected:** Hover tooltip shows exact count per slice

#### Step 6 — Verify empty data state

> **How to trigger:** Create a chart component pointing to a non-existent column or table with no data
> ✅ **Expected:** "No data available" message centered in the card — no JavaScript error, no blank card

---

### Step 1 — List all chart components in a dashboard

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID" \
  | jq '.components[] | select(.component_type | startswith("chart")) | {id, component_type, title, config: (.config | fromjson)}'
```
> Note the IDs for each type, assign them:
```bash
LINE_COMP="<chart_line id>"
BAR_COMP="<chart_bar id>"
AREA_COMP="<chart_area id>"
PIE_COMP="<chart_pie id>"
```

---

### Step 2 — Fetch and verify Line chart data

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$LINE_COMP/data" \
  | jq '{point_count: (.data.data | length), first_point: .data.data[0], last_point: .data.data[-1]}'
# Expected:
# {
#   "point_count": 8,
#   "first_point": {"date": "2024-01-15", "value": 2},
#   "last_point":  {"date": "2024-08-30", "value": 1}
# }
```

---

### Step 3 — Fetch and verify Bar chart data

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$BAR_COMP/data" \
  | jq '.data.data[] | {label, value}'
# Expected (orders grouped by status):
# {"label": "shipped",   "value": 3}
# {"label": "delivered", "value": 3}
# {"label": "pending",   "value": 1}
# {"label": "cancelled", "value": 1}
```

---

### Step 4 — Fetch and verify Area chart data

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$AREA_COMP/data" \
  | jq '{point_count: (.data.data | length), sample: .data.data[:3]}'
# Expected: same {date, value} array as line chart (uses resolveTimeSeries)
```

---

### Step 5 — Fetch and verify Pie chart data

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$PIE_COMP/data" \
  | jq '.data.data[] | {label, value}'
# Expected (same shape as bar — label/value pairs for each slice)
```

---

### Step 6 — Manually create all 4 chart types for a fresh test

```bash
# LINE — orders over time
LINE_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "chart_line",
    "title": "Orders Over Time",
    "config": {"table_name": "test_orders", "date_col": "order_date", "aggregation": "count"},
    "position_x": 0, "position_y": 30, "width": 6, "height": 4
  }' | jq -r '.component.id')

# BAR — orders by status
BAR_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "chart_bar",
    "title": "Orders by Status",
    "config": {"table_name": "test_orders", "group_by": "status", "aggregation": "count"},
    "position_x": 0, "position_y": 35, "width": 6, "height": 4
  }' | jq -r '.component.id')

# AREA — revenue over time
AREA_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "chart_area",
    "title": "Revenue Over Time",
    "config": {"table_name": "test_orders", "date_col": "order_date", "column": "unit_price", "aggregation": "sum"},
    "position_x": 0, "position_y": 40, "width": 6, "height": 4
  }' | jq -r '.component.id')

# PIE — orders by category
PIE_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "chart_pie",
    "title": "Orders by Category",
    "config": {"table_name": "test_orders", "group_by": "category", "aggregation": "count"},
    "position_x": 0, "position_y": 45, "width": 6, "height": 4
  }' | jq -r '.component.id')

echo "LINE=$LINE_COMP BAR=$BAR_COMP AREA=$AREA_COMP PIE=$PIE_COMP"
```

> Reload the dashboard page — all 4 new charts appear below the existing components, each with its type badge and subtitle.

---

### Step 7 — Test empty data state via API

```bash
# Create chart pointing to non-existent column → should return empty data array
EMPTY_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "chart_bar",
    "title": "Empty Chart Test",
    "config": {"table_name": "test_orders", "group_by": "nonexistent_column", "aggregation": "count"},
    "position_x": 0, "position_y": 50
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$EMPTY_COMP/data" \
  | jq '.data'
# Expected: {"data": []}   ← not an error, just no results
```
> 🖥️ On screen: that chart tile shows "No data available" message (not a blank card or crash)

---

### Data Shape Reference

| Chart Type | Resolver | Data Shape |
|------------|----------|------------|
| `chart_line` | `resolveTimeSeries()` | `{ data: [{ date: string, value: number }] }` |
| `chart_area` | `resolveTimeSeries()` | `{ data: [{ date: string, value: number }] }` |
| `chart_bar`  | `resolveGroupedBar()` | `{ data: [{ label: string, value: number }] }` |
| `chart_pie`  | `resolvePieDistribution()` | `{ data: [{ label: string, value: number }] }` |

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Chart badge not visible | Old component without badge code | Frontend updated — hard-reload browser |
| Config subtitle missing | `date_col`/`group_by`/`column` absent from config | Re-create component with full config |
| Line chart shows flat line | `date_col` value in data not ISO format | Check sample records — date should be `YYYY-MM-DD` or ISO string |
| Bar/Pie shows only 1 group | All records have same value for `group_by` column | Use a column with multiple distinct values |
| Area gradient not visible | Browser compositing issue | Try a different browser; gradient uses SVG `linearGradient` |
| Empty chart crashes | React error on null data | Fixed — chart cards return `<EmptyChart>` when `data.data` is empty |

---

## Scenario 17: Dashboard Table Component — Pagination

**Phase:** Auto Dashboard Generation
**Features:** Server-side pagination via `limit`/`offset` query params, client-side Prev/Next controls, "Showing X–Y of Z" counter, column filtering
**Status:** ✅ Implemented
**Time:** ~10 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Frontend — `TableCard` | `apps/web/src/app/(app)/sense/projects/[id]/dashboards/[dashId]/page.tsx` |
| Pagination style | Server-side — each page click fires a new API request with `?limit=10&offset=N` |
| Page size | `TABLE_PAGE_SIZE = 10` rows per page |
| Header | Shows "Showing X–Y of Z records" and `‹ page / total ›` Prev/Next controls |
| Self-fetching | `TableCard` manages its own `page` state and data fetch; `DashboardComponent` passes a `fetchPage` callback |
| Column filtering | Columns starting with `_` (e.g. `_record_id`) are always hidden |
| Max visible columns | 8 — truncates wider tables for readability |
| Backend — route update | `GET /components/:compId/data?limit=N&offset=N` — query params override stored config for `table` type only |
| Backend — `resolveTable()` | Already reads `cfg.limit` / `cfg.offset` — no change needed; route merges query params into cfg |
| Loading state | Spinner shown inside table body while each page loads |

---

### How to Test from the UI

#### Step 1 — Open a dashboard with a table component

1. Go to **Sense** → open a project → **Dashboards** tab → open any dashboard
2. Scroll down to find a table card (taller card with row data)

#### Step 2 — Verify "Showing X–Y of Z" counter

> 🖥️ **On Screen (header row of table card):**
> - Left side: title + `Showing 1–10 of 42 records` (or whatever the total is)
> - Right side: `‹  1 / 5  ›` pagination controls
>
> ✅ **Expected:** Numbers are accurate — `from = (page × 10) + 1`, `to = min((page+1) × 10, total)`

#### Step 3 — Click Next page

> 🖥️ **Action:** Click the `›` button in the top-right of the table card
> ✅ **Expected:** A spinner briefly appears in the table body
> ✅ **Expected:** Rows update to records 11–20
> ✅ **Expected:** Header now shows `Showing 11–20 of 42 records` and `2 / 5`
> ✅ **Expected:** `‹` (prev) button is now enabled; `›` is disabled when on the last page

#### Step 4 — Click Prev page

> 🖥️ **Action:** Click `‹` to go back to page 1
> ✅ **Expected:** Rows back to records 1–10, counter resets, prev button disables again

#### Step 5 — Verify column filtering

> 🖥️ **On Screen:** Column headers in the table
> ✅ **Expected:** No `_record_id` or other `_`-prefixed columns visible
> ✅ **Expected:** Real data columns only (e.g. `order_id`, `customer_name`, `status`, `unit_price`)

#### Step 6 — Verify null rendering

> If a cell value is null:
> ✅ **Expected:** Shown as italic faded `null` text (not empty string, not "undefined")

#### Step 7 — Verify disabled state on first/last page

> On page 1: `‹` button is greyed out, cursor is `not-allowed`
> On last page: `›` button is greyed out
> ✅ **Expected:** No error thrown when clicking disabled buttons

---

### Step 1 — Find a table component ID

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID" \
  | jq '.components[] | select(.component_type == "table") | {id, title}'
```
```bash
TABLE_COMP="<table component id>"
```

---

### Step 2 — Fetch page 1 (records 1–10)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$TABLE_COMP/data?limit=10&offset=0" \
  | jq '{rows: (.data.rows | length), total: .data.total, first_row: .data.rows[0]}'
# Expected:
# { "rows": 10, "total": 42, "first_row": {"order_id": "ORD-001", ...} }
```

---

### Step 3 — Fetch page 2 (records 11–20)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$TABLE_COMP/data?limit=10&offset=10" \
  | jq '{rows: (.data.rows | length), total: .data.total, first_row: .data.rows[0]}'
# Expected:
# { "rows": 10, "total": 42, "first_row": {"order_id": "ORD-011", ...} }
```

---

### Step 4 — Fetch last partial page

```bash
# If total = 42, page 5 = offset 40, should return 2 rows
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$TABLE_COMP/data?limit=10&offset=40" \
  | jq '{rows: (.data.rows | length), total: .data.total}'
# Expected: { "rows": 2, "total": 42 }
```

---

### Step 5 — Create a fresh table component for testing

```bash
TABLE_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "table",
    "title": "All Orders",
    "config": {"table_name": "test_orders", "limit": 10},
    "position_x": 0, "position_y": 60, "width": 12, "height": 6
  }' | jq -r '.component.id')

echo "TABLE_COMP=$TABLE_COMP"

# Verify page 1
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$TABLE_COMP/data?limit=10&offset=0" \
  | jq '{rows: (.data.rows | length), total: .data.total}'
```

---

### Step 6 — Verify `_record_id` is filtered from API response

```bash
# Confirm _record_id is present in raw data (it's always added by resolveTable)
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$TABLE_COMP/data?limit=1" \
  | jq '.data.rows[0] | keys'
# Expected: ["_record_id", "category", "customer_name", "order_date", ...]
# The _record_id IS in the API response; the UI filters it out (startsWith('_'))
```

---

### Pagination Math Reference

| Total Records | Page Size | Total Pages | Page 1 shows | Page 5 shows |
|---------------|-----------|-------------|--------------|--------------|
| 8 | 10 | 1 | 1–8 | — |
| 42 | 10 | 5 | 1–10 | 41–42 |
| 100 | 10 | 10 | 1–10 | 91–100 |
| 0 | 10 | 1 | "No records" | — |

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Prev/Next buttons not visible | Old `TableCard` without pagination (pre-scenario-17) | Hard-reload browser; ensure latest frontend build |
| `›` never disables | `total` is 0 or null from API | Check `resolveTable()` returns `total` field; confirm `table_name` config is correct |
| Page 2 shows same rows as page 1 | Backend not reading query params | Confirm `GET /components/:id/data?limit=10&offset=10` — route must merge query params into cfg |
| `_record_id` visible as column | UI not filtering `_`-prefixed keys | `cols` is computed as `Object.keys(row).filter(k => !k.startsWith('_'))` — check frontend build |
| Spinner stuck forever | `fetchPage` throws unhandled error | Open browser DevTools → Network tab → check component data request; catch returns `{rows:[], total:0}` |
| Table height too small | Dashboard `heightPx` for table | Currently fixed at 340px; increase component `height` config if needed |

---

## Scenario 18: Dashboard Insight & Summary Components

**Phase:** Auto Dashboard Generation
**Features:** AI-generated text insights, visual distinction between `insight` and `summary` types, regenerate button, prompt subtitle, fallback text when AI unavailable
**Status:** ✅ Implemented
**Time:** ~10 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Frontend — `InsightCard` | `apps/web/src/app/(app)/sense/projects/[id]/dashboards/[dashId]/page.tsx` |
| Component types | `insight` (violet, Sparkles icon) vs `summary` (indigo, FileText icon) |
| Type badge | `INSIGHT` or `SUMMARY` colored pill in header |
| Prompt subtitle | `config.prompt` shown in small italic muted text below title |
| Regenerate button | `↻` icon in header — re-calls component data endpoint, spinner during fetch |
| `DashboardComponent` | Exposes `handleRefetch()` → re-fires `fetchData()` with `refetching` state |
| Backend resolver | `resolveAIInsight()` in `component-resolver.ts` — fetches count + 5 sample rows → AI service |
| AI service endpoint | `POST /sense/generate-insight` — LLM prompt: task + record count + sample → 2-3 sentence insight |
| Fallback (no LLM) | Returns `"This dataset contains N records."` — always non-error |
| Static summary | If no `table_name` in config, returns `cfg.text` directly — no AI call |

---

### How to Test from the UI

#### Step 1 — Open a dashboard with insight/summary cards

1. Go to **Sense** → open a project → **Dashboards** tab → open an AI-generated dashboard
2. Scroll down past KPI row and charts to find insight/summary cards

#### Step 2 — Distinguish INSIGHT vs SUMMARY type

> 🖥️ **On Screen:** Each card header shows:
> - **Violet card** + ✨ Sparkles icon + `INSIGHT` badge → AI analysis of a single table
> - **Indigo card** + 📄 FileText icon + `SUMMARY` badge → static or cross-table summary
>
> ✅ **Expected:** Two visually distinct card styles

#### Step 3 — Read the insight text

> ✅ **Expected:** 2–3 sentence data-driven insight (e.g. "The dataset contains 42 orders across 6 product categories. Electronics account for the highest revenue at 38%.")
>
> If AI service is down:
> ✅ **Expected:** Fallback text "This dataset contains N records." — not an error card

#### Step 4 — Verify prompt subtitle

> 🖥️ **On Screen:** Below the title, small italic muted text:
> `Prompt: Summarize order patterns and highlight trends`
>
> ✅ **Expected:** Exact `prompt` value from component config is displayed

#### Step 5 — Click the Regenerate button

> 🖥️ **Action:** Click `↻` icon in the top-right of an insight card
> ✅ **Expected:** Icon spins, text changes to "Regenerating…"
> ✅ **Expected:** 3–10 seconds later, new insight text appears (AI varies each call slightly)
> ✅ **Expected:** Button re-enables after fetch completes

#### Step 6 — Test fallback when AI is unavailable

> Stop the AI service (or point insight at an empty table)
> ✅ **Expected:** Card shows fallback: "This dataset contains N records."
> ✅ **Expected:** No error card, no crash — graceful degradation

---

### Step 1 — List insight/summary components in a dashboard

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID" \
  | jq '.components[] | select(.component_type | IN("insight","summary")) | {id, component_type, title, config: (.config | fromjson)}'
```
```bash
INSIGHT_COMP="<insight component id>"
```

---

### Step 2 — Fetch AI-generated insight

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$INSIGHT_COMP/data" \
  | jq '.data'
# Expected:
# { "text": "The dataset contains 42 orders across 6 product categories. Electronics account for the highest revenue..." }
```

---

### Step 3 — Create insight component with custom prompt

```bash
INSIGHT_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "insight",
    "title": "Revenue Analysis",
    "config": {
      "table_name": "test_orders",
      "prompt": "Identify the top revenue drivers and any anomalies in pricing"
    },
    "position_x": 0, "position_y": 70, "width": 6, "height": 3
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$INSIGHT_COMP/data" \
  | jq '.data.text'
# Expected: Insight mentioning pricing, revenue drivers, or anomalies per the prompt
```

---

### Step 4 — Create summary component with static text (no AI call)

```bash
SUMMARY_COMP=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "component_type": "summary",
    "title": "Dashboard Overview",
    "config": {
      "text": "This dashboard tracks order analytics across all product categories. Data refreshes daily."
    },
    "position_x": 0, "position_y": 75, "width": 6, "height": 3
  }' | jq -r '.component.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$SUMMARY_COMP/data" \
  | jq '.data.text'
# Expected: "This dashboard tracks order analytics across all product categories. Data refreshes daily."
# Returned directly from config — no AI call made (no table_name in config)
```

---

### Step 5 — Direct AI service call (bypass Node API)

```bash
curl -s -X POST http://localhost:8001/sense/generate-insight \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Summarize order patterns and identify top categories",
    "record_count": 42,
    "sample_records": [
      {"order_id": "ORD-001", "status": "shipped", "unit_price": 299.99, "category": "Electronics"},
      {"order_id": "ORD-002", "status": "pending", "unit_price": 49.99,  "category": "Clothing"},
      {"order_id": "ORD-003", "status": "delivered","unit_price": 89.99,  "category": "Electronics"}
    ]
  }' | jq '.insight'
# Expected: 2-3 sentence insight e.g. "Electronics is the top category at 66% of sample orders..."
```

---

### Step 6 — Fallback when AI service is unavailable

```bash
# With AI service stopped, the node API should return fallback text
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$INSIGHT_COMP/data" \
  | jq '.data.text'
# Expected: "This dataset contains 42 records."   ← not null, not an error
```

---

### Component Type Reference

| Property | `insight` | `summary` |
|----------|-----------|-----------|
| Card color | Violet | Indigo |
| Icon | ✨ Sparkles | 📄 FileText |
| Badge | `INSIGHT` (violet) | `SUMMARY` (indigo) |
| Typical use | AI analysis of a single table | Static overview or pre-written narrative |
| Config: `table_name` | Required for AI call | Optional — omit for static text |
| Config: `prompt` | Custom AI task instruction | Not used for static text |
| Config: `text` | Not used | Returned as-is when no `table_name` |
| Resolver path | `resolveAIInsight()` → AI service | Same, or `{ text: cfg.text }` if no tableId |

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Both types look identical (both violet) | `type` prop not passed to `InsightCard` | Check `DashboardComponent` passes `type={comp.component_type}` — hard-reload browser |
| Regenerate button not visible | `onRefetch` not wired in `DashboardComponent` | Ensure `onRefetch={handleRefetch}` is passed in the switch case |
| Insight shows "No insight available." | `data.text` is null | Check `resolveAIInsight` — table may have 0 records |
| Insight shows fallback "This dataset contains N records." | AI service down or LLM not configured | Expected — start AI service and set `OPENAI_API_KEY` |
| Regenerate spins indefinitely | AI service timeout | `resolveAIInsight` uses `AbortSignal.timeout(30_000)` — returns fallback after 30 s |
| Static summary triggers AI call | `table_name` in config | Remove `table_name` from config to force `cfg.text` path |

---

## Scenario 18a: Dashboard Builder — Drag & Drop, Edit, Add Components

**Phase:** Dashboard Builder
**Status:** ✅ Implemented
**Features:** `react-grid-layout` drag/drop/resize, component palette, edit modal with AI prompt + manual config, save layout, run all, delete components
**Prerequisites:** At least one dashboard exists (run Scenario 14 first)
**Time:** ~15 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Grid layout | `react-grid-layout` (Responsive) | 12-col drag/drop/resize grid with breakpoints (lg=12, md=8, sm=4) |
| Component palette | Top bar in edit mode | 9 draggable pills: KPI, Bar Chart, Line Chart, Area Chart, Pie Chart, Table, Insight, Summary, Divider |
| Edit modal | `ComponentEditModal` in page.tsx | Two tabs: AI Prompt (natural language) + Manual Config (dropdowns) |
| AI config generator | `POST /v1/sense/projects/:id/generate-component-config` (API) → `POST /sense/generate-component-config` (AI service) | Takes prompt + schema → returns component_type + title + config |
| Layout persistence | `PATCH /v1/sense/projects/:id/dashboards/:dashId/components/:compId` | Saves position_x, position_y, width, height per component |
| `_ai_prompt` field | Stored in config JSON by AI dashboard generator | Original AI prompt that created each component — shown in edit modal |

---

### Step 1 — Open a dashboard in Edit mode

> 🖥️ **On Screen:** Sense → project → **Dashboards** tab → click any dashboard
> 🖱️ **Action:** Click **"Edit"** button (top-right, pencil icon)
> ✅ **Expected:**
> - Button changes to **"Exit Edit"**
> - Component palette bar appears below header (ADD · KPI · Bar Chart · Line Chart · ...)
> - Each component gets a header with: drag handle (⠿), title, type badge, pencil (edit), trash (delete) icons
> - Share/Export buttons are hidden (only visible in view mode)
> - **"Save Layout"** and **"Run All"** buttons appear in header

---

### Step 2 — Add a new KPI component

> 🖱️ **Action:** Click **"KPI"** pill in the palette bar
> ✅ **Expected:**
> - A new KPI component appears at the bottom of the grid
> - Edit modal opens automatically for the new component
> - Modal shows **AI Prompt** tab (default)

---

### Step 3 — Configure via AI Prompt

> 🖱️ **Action:** In the edit modal AI Prompt tab, type: `Show total revenue with dollar sign`
> 🖱️ **Action:** Click **"Generate Config"**
> ✅ **Expected:**
> - Spinner shows "Generating..."
> - Preview card appears showing: `component_type: kpi`, `title: Total Revenue`, `config: {table_name: test_orders, column: unit_price, aggregation: sum, prefix: $}`
> 🖱️ **Action:** Click **"Apply & Save"**
> ✅ **Expected:** Modal closes, KPI tile shows `$3.3K` with SUM badge

---

### Step 4 — Configure via Manual Config

> 🖱️ **Action:** Click pencil icon on any existing component
> 🖱️ **Action:** In the modal, click **"Manual Config"** tab
> ✅ **Expected:** Dropdowns appear for Table, Column, Aggregation, Group By, Date Column (depending on component type)
> 🖱️ **Action:** Change aggregation from COUNT to AVG → click **"Save"**
> ✅ **Expected:** Component updates with new data after page refresh

---

### Step 5 — View AI prompt that created a component

> 🖱️ **Action:** Click pencil icon on any AI-generated component
> ✅ **Expected:** The **AI Prompt** tab shows the pre-filled prompt that originally created this component
> - e.g., "Total number of orders placed." for the Total Orders KPI
> - e.g., "Distribution of orders by status." for the bar chart

---

### Step 6 — Drag to rearrange

> 🖱️ **Action:** Grab the drag handle (⠿ icon, top-left of any component)
> 🖱️ **Action:** Drag to a new position on the grid
> ✅ **Expected:** Other components shift to make room (vertical compaction)
> ✅ **Expected:** "Save Layout" button becomes enabled (highlighted)

---

### Step 7 — Resize a component

> 🖱️ **Action:** Grab the bottom-right corner of a chart component
> 🖱️ **Action:** Drag to make it wider or taller
> ✅ **Expected:** Component resizes, chart re-renders to fill new size
> ✅ **Expected:** "Save Layout" button becomes enabled

---

### Step 8 — Save Layout

> 🖱️ **Action:** Click **"Save Layout"** (only enabled when changes exist)
> ✅ **Expected:** Button shows spinner, then resets. All positions are persisted.
> ✅ **Expected:** Refresh the page → layout is preserved

---

### Step 9 — Delete a component

> 🖱️ **Action:** Click the trash icon (🗑) on any component's header
> ✅ **Expected:** Component disappears immediately from the grid

---

### Step 10 — Run All (refresh all data)

> 🖱️ **Action:** Click **"Run All"** in the header
> ✅ **Expected:** All components re-fetch their data from the server. Loading spinners may briefly appear.

---

### Step 11 — Exit Edit mode

> 🖱️ **Action:** Click **"Exit Edit"**
> ✅ **Expected:**
> - Palette bar disappears
> - Component headers (drag handle, edit, delete) disappear
> - Share and Export PDF buttons reappear
> - Clean view-only dashboard

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Palette pills not visible | Not in edit mode | Click **"Edit"** button first |
| Components can't be dragged | Clicking on content, not drag handle | Grab the ⠿ grip icon specifically |
| "Save Layout" always disabled | No position changes made | Drag or resize a component first |
| New component shows "No data" | Config not set yet | Click pencil → set table/column via AI prompt or manual config |
| Grid looks broken on narrow screen | Responsive breakpoint | Normal — grid stacks to 4-col on small screens |
| Edit modal empty dropdowns | Tables not loaded | Tables load when entering edit mode — wait 1s or re-enter edit mode |

---

## Scenario 18b: Dashboard AI Prompt — Error Handling & Suggestions

**Phase:** Dashboard Builder
**Status:** ✅ Implemented
**Features:** Smart error messages with actionable suggestions when AI prompt fails, clickable suggestion chips, validation for tables/columns/schema
**Prerequisites:** Dashboard builder working (Scenario 18a)
**Time:** ~10 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| AI endpoint | `POST /sense/generate-component-config` (AI service) | Validates prompt, schema, generates config or returns `{error, suggestions[]}` |
| API proxy | `POST /v1/sense/projects/:id/generate-component-config` (API gateway) | Loads project schema + relationships, forwards to AI service |
| Frontend | `ComponentEditModal` → AI Prompt tab | Displays error box + clickable "Try instead:" suggestions |
| Validation layers | 1. Empty prompt check, 2. No schema check, 3. No LLM check, 4. AI-level validation, 5. Post-AI table/column existence check | Each returns error + specific suggestions |

---

### Error Scenarios to Test

#### Test 1 — Empty prompt

> 🖱️ **Action:** Open edit modal → AI Prompt tab → leave textarea empty → click **"Generate Config"**
> ✅ **Expected:** Button is disabled (greyed out) when prompt is empty

> 🖱️ **Action:** Type just spaces → click Generate
> ✅ **Expected:** Error: _"Please describe what you want to see on the dashboard."_
> ✅ **Expected:** Suggestions appear:
> - "Example: Show total number of orders as a KPI"
> - "Example: Bar chart of orders grouped by status"
> - "Example: Revenue trend over time by order_date"
> 🖱️ **Action:** Click any "Example:" suggestion
> ✅ **Expected:** The suggestion text fills the prompt textarea

---

#### Test 2 — Reference a non-existent table

> 🖱️ **Action:** Type: `Show revenue from the payments table` → Generate
> ✅ **Expected:** Error: _"The requested table 'payments' does not exist in the schema."_
> ✅ **Expected:** Suggestions:
> - "Use the 'test_orders' table instead."
> - "Request revenue data from a different available table."

---

#### Test 3 — Reference non-existent columns

> 🖱️ **Action:** Type: `Show average salary per department` → Generate
> ✅ **Expected:** Error: _"No salary or department columns in the available schema."_
> ✅ **Expected:** Suggestions about using available columns instead

---

#### Test 4 — Valid prompt succeeds

> 🖱️ **Action:** Type: `Show total revenue with dollar sign` → Generate
> ✅ **Expected:** Green preview card appears with:
> - Type: `kpi`
> - Title: `Total Revenue`
> - Config: `table_name: test_orders, column: unit_price, aggregation: sum, prefix: $`
> 🖱️ **Action:** Click **"Apply & Save"**
> ✅ **Expected:** Component updates with real data

---

#### Test 5 — AI suggests correct chart type automatically

> 🖱️ **Action:** Add a new component (any type) → type: `Show how orders trend over time` → Generate
> ✅ **Expected:** AI auto-detects `chart_line` type with `date_col: order_date`
> ✅ **Expected:** If component was created as KPI, AI may suggest a different type in the preview

---

#### Test 6 — Project with no synced data

> Create a fresh empty project → add a dashboard → try to edit a component
> 🖱️ **Action:** Type any prompt → Generate
> ✅ **Expected:** Error: _"No tables found. Sync data first."_
> ✅ **Expected:** Suggestions: "Go to Overview tab and sync", "Upload a CSV"

---

### Quick Prompt Ideas (shown as chips below the textarea)

Each component type shows relevant prompt suggestions:

| Component Type | Prompt Ideas |
|---------------|-------------|
| KPI | "Show total number of orders", "Display total revenue from unit_price", "Show average order value" |
| Bar Chart | "Show orders grouped by product", "Orders by status as a bar chart", "Top 5 customers by order count" |
| Line Chart | "Show orders over time by order_date", "Revenue trend over time" |
| Area Chart | "Cumulative revenue over time", "Order volume trend by date" |
| Pie Chart | "Distribution of orders by status", "Product mix by order count" |
| Table | "Show all orders sorted by date", "Display top 10 most recent orders" |
| Insight | "Summarize key trends in order data", "Identify top revenue drivers" |
| Summary | "Write executive summary of sales data", "Overview of order patterns" |

> 🖱️ **Action:** Click any prompt idea chip
> ✅ **Expected:** Text fills into the prompt textarea (ready to Generate)

---

### Error Display UI Reference

When an error occurs, the modal shows:

```
┌─────────────────────────────────────────┐
│ ⚠ Table 'payments' not found in data.  │
│                                         │
│ Try instead:                            │
│ • Available tables: test_orders,        │
│   test_customers                        │
│ ✨ Try: Show total orders from          │  ← clickable
│   test_orders                           │
│ ✨ Try: Bar chart of test_orders        │  ← clickable
│   grouped by status                     │
└─────────────────────────────────────────┘
```

- Lines starting with "Try:" or "Example:" are **clickable** — they fill the prompt field
- Other lines (like "Available tables:") are informational only
- Red border + AlertCircle icon for the error section

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| "AI generation failed" (no suggestions) | AI service down | Start: `cd apps/ai-service && uvicorn app.main:app --port 8001` |
| "No LLM configured" | No OpenAI key | Go to Settings → LLM Connector → add OpenAI key, OR set `OPENAI_API_KEY` in `.env` |
| Suggestions not clickable | Text doesn't start with "Try:" or "Example:" | Expected — only actionable suggestions are clickable |
| Generate button stays disabled | Prompt field is empty or whitespace only | Type at least one word |
| AI returns wrong chart type | Prompt is ambiguous | Be more specific: "bar chart of..." or "line chart showing..." |
| Config preview shows wrong column | AI hallucinated a column name | Post-validation catches this and shows error with available columns |

---

## Scenario 19: AI Chat — Basic Natural Language Questions

**Phase:** AI Chat
**Features:** Qdrant semantic search → Python LLM → answer with query-type badge, evidence sources, SQL result table, suggested questions, conversation persistence
**Status:** ✅ Implemented
**Time:** ~15 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Frontend — `SenseChatPanel` | `apps/web/src/components/sense/SenseChatPanel.tsx` |
| Query type badge | Each AI response shows a color-coded pill: `EXPLORE` (violet), `LOOKUP` (blue), `AGGREGATE` (green) |
| Evidence sources | Collapsible "N sources" section below answer — lists table/column references cited by AI |
| SQL result table | Inline mini-table shown when API returns `sqlResult` (aggregate queries only) |
| Suggested questions | Shown when chat is empty; fetched from `GET /chat/suggestions` (AI-generated per schema) |
| Message persistence | Stored in `localStorage` keyed by `sense_chat_{projectId}` — survives page refresh |
| Conversation history | Last 6 messages sent as `history` array for multi-turn context |
| Backend — chat route | `POST /v1/sense/projects/:id/chat` — Qdrant search → schema context → Python LLM → optional SQL → refine |
| Backend — pipeline | 1. Embed question → Qdrant search; 2. Load schema + relationships; 3. Call Python `/sense/chat`; 4. Execute safe SQL if `needs_sql`; 5. Refine answer via `/sense/chat/refine` |
| `isSafeQuery()` | Only `SELECT` without `DROP/DELETE/INSERT/UPDATE/ALTER/ATTACH` allowed |
| Fallback | No LLM: "AI chat is not available — no LLM configured." / No Qdrant: continues with schema-only context |
| Python `/sense/chat` | Returns `{ answer, evidence, query_type, suggested_sql, needs_sql }` |

---

### How to Test from the UI

#### Step 1 — Open the chat panel

1. Go to **Sense** → open any project that has synced data
2. Click the **Ask** button in the top-right of the project page
3. ✅ **Expected:** A 420 px right-side drawer slides in with header "Ask about {project name}"

#### Step 2 — Verify suggested questions appear

> 🖥️ **On Screen (empty chat state):**
> - List of 3–5 AI-generated questions tailored to your schema
> - e.g. "What are the top product categories by order count?", "Which customers have the highest order values?"
>
> ✅ **Expected:** Clicking any suggestion fires it as a question immediately

#### Step 3 — Ask a schema exploration question (EXPLORE type)

> 🖱️ **Action:** Type `What columns does the test_orders table have?` → press Enter or click Send
>
> 🖥️ **On Screen (AI response bubble):**
> - Violet `EXPLORE` badge at the top
> - 2-4 sentence answer listing columns with descriptions
> - Collapsible "N sources" link (click to expand — shows table/column references)
>
> ✅ **Expected:** No SQL result table (this is a schema question, not aggregate)

#### Step 4 — Ask a lookup question (LOOKUP type)

> 🖱️ **Action:** Type `Which orders were placed by Alice Johnson?`
>
> 🖥️ **On Screen:**
> - Blue `LOOKUP` badge
> - Answer naming specific order IDs (e.g. ORD-001, ORD-003)
> - Sources show the records found via Qdrant semantic search
>
> ✅ **Expected:** Answer cites specific records from the data (not just schema)

#### Step 5 — Ask about data types/categories (EXPLORE type)

> 🖱️ **Action:** Type `What types of products are in the data?`
>
> ✅ **Expected:** AI lists distinct product categories from the data (Electronics, Clothing, etc.)

#### Step 6 — Test multi-turn conversation

> 🖱️ **Action 1:** Ask `How many tables are in this project?`
> 🖱️ **Action 2:** Follow up with `What are the column names of the first one?`
>
> ✅ **Expected:** Second answer uses context from the first — AI understands "the first one"

#### Step 7 — Test message persistence

> 🖱️ **Action:** Ask a question, then refresh the browser page, reopen the chat panel
> ✅ **Expected:** Previous messages are still there (loaded from `localStorage`)

#### Step 8 — Clear chat

> 🖱️ **Action:** Click the 🗑️ trash icon in the chat header
> ✅ **Expected:** Messages cleared, suggested questions reload, `localStorage` entry removed

---

### Step 1 — Schema exploration question (EXPLORE)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What columns does the test_orders table have?", "history": []}' \
  | jq '{answer: .answer, queryType: .queryType, evidence_count: (.evidence | length)}'
# Expected:
# {
#   "answer": "The test_orders table has columns: order_id, customer_name, ...",
#   "queryType": "explore",
#   "evidence_count": 0
# }
```

---

### Step 2 — Lookup question (LOOKUP — uses Qdrant results)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "Which orders were placed by Alice Johnson?", "history": []}' \
  | jq '{answer: .answer, queryType: .queryType, sqlResult: .sqlResult}'
# Expected:
# {
#   "answer": "Alice Johnson placed orders ORD-001 and ORD-003...",
#   "queryType": "lookup",
#   "sqlResult": null
# }
```

---

### Step 3 — Data categories question

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What types of products are in the data?", "history": []}' \
  | jq '.answer'
# Expected: Lists distinct product categories from the data
```

---

### Step 4 — Multi-turn conversation (history)

```bash
# Turn 1
T1_ANSWER=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many tables are in this project?", "history": []}' \
  | jq -r '.answer')

echo "Turn 1: $T1_ANSWER"

# Turn 2 — follow-up using history
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"question\": \"What are the column names of the first one?\",
    \"history\": [{\"role\": \"user\", \"content\": \"How many tables are in this project?\"}, {\"role\": \"assistant\", \"content\": \"$T1_ANSWER\"}]
  }" \
  | jq '.answer'
# Expected: Answer references the table name from turn 1
```

---

### Step 5 — Get suggested questions

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat/suggestions" \
  | jq '.questions[]'
# Expected: 3-5 questions tailored to the project's schema
# e.g. "What are the top product categories by order volume?"
#      "Which customer placed the most orders?"
#      "What is the date range of orders in the dataset?"
```

---

### Step 6 — Fallback when AI service is unavailable

```bash
# With AI service stopped
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many orders?", "history": []}' \
  | jq '.answer'
# Expected: "I could not connect to the AI service. Please try again."
# (Not an error response — HTTP 200 with graceful message)
```

---

### Chat Pipeline Reference

```
User question
    │
    ├─ 1. Embed question → Qdrant search (top 10 records by semantic similarity)
    │       └─ Falls back gracefully if Qdrant unavailable
    │
    ├─ 2. Load schema context (tables + columns + record counts)
    │      + Load relationships (FK links between tables)
    │
    ├─ 3. POST /sense/chat (Python AI)
    │       Input: question + schema + qdrant_results + relationships + history
    │       Output: { answer, evidence, query_type, suggested_sql, needs_sql }
    │
    ├─ 4. If needs_sql=true AND isSafeQuery(sql):
    │       Execute SQL against sense_records (SQLite)
    │       sqlResult = rows[]
    │
    └─ 5. If sqlResult exists:
            POST /sense/chat/refine (Python AI)
            Input: question + original_answer + sql_result
            Output: refined answer incorporating exact numbers
```

---

### Query Type Reference

| `queryType` | Badge color | Triggered when | SQL executed |
|-------------|-------------|----------------|--------------|
| `explore`   | Violet      | Schema/structure questions | No |
| `lookup`    | Blue        | Find specific records (uses Qdrant) | No |
| `aggregate` | Green       | COUNT/SUM/AVG/GROUP BY questions | Yes (if safe) |

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Chat panel doesn't open | `chatOpen` state not triggered | Click the **Ask** button on project page; check `useState(false)` for `chatOpen` |
| No suggested questions | AI service down or no tables synced | Sync at least one connector first; check `GET /chat/suggestions` returns `questions` array |
| Badge not showing on responses | Old chat history in `localStorage` | Clear chat (🗑️ button) — old messages don't have `queryType` field |
| All answers are "explore" | LLM not generating `needs_sql=true` | Normal for schema questions; use explicit aggregate wording ("How many", "Total", "Sum of") |
| Answer lacks specific data | Qdrant not indexed | Run vector indexing first; chat still works but uses schema context only |
| "AI chat is not available" | No LLM configured | Set `OPENAI_API_KEY` or compatible LLM in AI service environment |

---

## Scenario 20: AI Chat — Aggregate Queries

**Phase:** AI Chat
**Features:** `isSafeQuery()` guard, SQLite execution on `sense_records`, answer refinement via `/sense/chat/refine`, `AGGREGATE` badge + SQL result table in UI
**Status:** ✅ Implemented
**Time:** ~10 min

### Implementation Notes

| Area | Detail |
|------|--------|
| `isSafeQuery()` | Allows only `SELECT` on `sense_records`; blocks DROP/DELETE/UPDATE/INSERT/CREATE/ALTER/TRUNCATE/ATTACH; max 2000 chars |
| SQL shape | `SELECT AGG(CAST(json_extract(data, '$.col') AS REAL)) FROM sense_records WHERE table_id = '<id>'` |
| Refinement | After SQL executes, `/sense/chat/refine` is called with `{question, original_answer, sql_result}` → produces final answer with exact numbers |
| UI — badge | Green `AGGREGATE` badge on message with BarChart2 icon |
| UI — result table | `SqlResultTable` component renders inline below the answer text (up to 10 rows, max 6 columns) |
| API response | `{ answer, queryType: "aggregate", evidence, sqlResult: [...rows] }` |

---

### How to Test from the UI

#### Step 1 — Ask a COUNT question

> 🖱️ **Action:** Type `How many orders have status shipped?` → Send
>
> 🖥️ **On Screen:**
> - Green `AGGREGATE` badge on the response
> - Exact number in the answer text (e.g. "There are 3 shipped orders")
> - Inline SQL result table showing `[{ "COUNT(*)": 3 }]`
>
> ✅ **Expected:** Number matches actual data in `test_orders`

#### Step 2 — Ask a SUM question

> 🖱️ **Action:** Type `What is the total value of all orders?`
>
> ✅ **Expected:** Answer states a total revenue figure with `AGGREGATE` badge
> ✅ **Expected:** SQL result table shows `[{ "SUM(...)": 2907.5 }]` (or similar)

#### Step 3 — Ask a GROUP BY question

> 🖱️ **Action:** Type `How many orders are in each status?`
>
> ✅ **Expected:** SQL result table shows multiple rows — one per status with count
> ✅ **Expected:** Answer prose summarises the breakdown (e.g. "3 shipped, 3 delivered, 1 pending, 1 cancelled")

#### Step 4 — Verify isSafeQuery blocks destructive SQL

> The AI should never be able to run a destructive query — blocked at the `isSafeQuery()` guard
> ✅ **Expected:** Even if you ask "delete all orders", no DELETE runs and the AI explains it can't

---

### Step 1 — COUNT query

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many shipped orders are there?", "history": []}' \
  | jq '{answer: .answer, queryType: .queryType, sqlResult: .sqlResult}'
# Expected:
# {
#   "answer": "There are 3 shipped orders in the dataset.",
#   "queryType": "aggregate",
#   "sqlResult": [{"COUNT(*)": 3}]
# }
```

---

### Step 2 — SUM query

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What is the total value of all orders?", "history": []}' \
  | jq '{answer: .answer, queryType: .queryType, sqlResult: .sqlResult}'
# Expected: queryType="aggregate", sqlResult has SUM value, answer states the total
```

---

### Step 3 — GROUP BY query

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many orders are in each status?", "history": []}' \
  | jq '{answer: .answer, sqlResult: .sqlResult}'
# Expected:
# {
#   "answer": "Orders by status: shipped=3, delivered=3, pending=1, cancelled=1",
#   "sqlResult": [
#     {"status": "shipped",   "count": 3},
#     {"status": "delivered", "count": 3},
#     {"status": "pending",   "count": 1},
#     {"status": "cancelled", "count": 1}
#   ]
# }
```

---

### Step 4 — AVG query

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What is the average order value?", "history": []}' \
  | jq '{answer: .answer, queryType: .queryType, sqlResult: .sqlResult}'
# Expected: queryType="aggregate", sqlResult has AVG value ≈ 363.44
```

---

### Step 5 — isSafeQuery acceptance/rejection rules

```bash
# ✅ Safe — SELECT on sense_records
echo "SELECT COUNT(*) FROM sense_records WHERE table_id = 'abc'" | grep -i "select\|sense_records"

# ❌ Blocked — no SENSE_RECORDS reference
# ❌ Blocked — contains DELETE
# ❌ Blocked — contains DROP
# ❌ Blocked — starts with UPDATE
# Any of these → sqlResult stays null, answer uses schema context only
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `queryType` is `"explore"` instead of `"aggregate"` | LLM didn't set `needs_sql=true` | Rephrase with explicit keywords: "How many", "Total", "Sum of", "Average" |
| `sqlResult` is null despite `queryType="aggregate"` | `isSafeQuery()` rejected the SQL | Check `suggested_sql` from AI service — must start with SELECT and reference SENSE_RECORDS |
| SQL result table not shown | Frontend not receiving `sqlResult` array | Confirm API returns `sqlResult` (not `sql_result`) — check camelCase |
| Answer doesn't include exact number | Refine step failed (AI service timeout) | `finalAnswer` falls back to `aiData.answer` — start AI service, retry |

---

## Scenario 21: AI Chat — Suggested Questions

**Phase:** AI Chat
**Features:** `GET /chat/suggestions` — AI-generated schema-tailored questions shown as clickable chips in empty chat state
**Status:** ✅ Implemented
**Time:** ~5 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Backend route | `GET /v1/sense/projects/:id/chat/suggestions` |
| Generation | Loads up to 5 tables with column names → `POST /sense/suggested-questions` on AI service |
| AI prompt | Generates 5 natural language questions relevant to the schema |
| Fallback | Returns `{ questions: [] }` if AI service is unavailable or no tables exist |
| UI — display | Shown as clickable border buttons when `messages.length === 0` in chat panel |
| UI — click action | Calls `handleSend(q)` directly — fires the question without user typing |
| UI — hide on first message | Suggestions disappear as soon as any message is sent |
| Reload on clear | Suggestions reload when chat is cleared (🗑️ button) |

---

### How to Test from the UI

#### Step 1 — Open chat with no prior messages

1. Open a project that has synced data
2. Click **Ask** to open the chat panel
3. If chat has prior messages, click the 🗑️ trash icon to clear

> 🖥️ **On Screen:**
> - "Suggested questions:" label in small muted text
> - 3–5 clickable bordered buttons with AI-generated questions
>
> ✅ **Expected:** Questions are specific to your schema (e.g. reference actual table/column names)

#### Step 2 — Click a suggested question

> 🖱️ **Action:** Click any suggestion button
>
> ✅ **Expected:** The question text appears as a user message immediately
> ✅ **Expected:** Loading spinner appears, then AI response with appropriate badge
> ✅ **Expected:** Suggestion chips disappear (replaced by the message thread)

#### Step 3 — Verify suggestions reload after clear

> 🖱️ **Action:** Click 🗑️ trash → clear chat
> ✅ **Expected:** Suggestions reload (may differ from previous set — AI varies)

#### Step 4 — Verify empty state when no tables exist

> Create a fresh project with no synced data → open its chat panel
> ✅ **Expected:** No suggestion chips, just the empty state: "Ask anything about your data"

---

### Step 1 — Fetch suggested questions

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat/suggestions" \
  | jq '.questions[]'
# Expected: 3–5 questions like:
# "What is the total number of orders in the dataset?"
# "Which product category has the highest order volume?"
# "What is the average order value per customer?"
# "How many orders were placed in each month?"
# "Which customer placed the most orders?"
```

---

### Step 2 — Verify no tables → empty suggestions

```bash
# Create empty project and check suggestions
EMPTY_PROJ=$(curl -s -X POST "http://localhost:4001/v1/sense/projects" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name": "Empty Test", "icon": "📦"}' | jq -r '.project.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$EMPTY_PROJ/chat/suggestions" \
  | jq '.questions'
# Expected: []  ← no tables, no questions generated
```

---

### Step 3 — Direct AI service call for suggested questions

```bash
curl -s -X POST http://localhost:8001/sense/suggested-questions \
  -H "Content-Type: application/json" \
  -d '{
    "project_name": "Order Analytics",
    "schema": [
      {
        "name": "test_orders",
        "display_name": "Orders",
        "description": "Customer orders",
        "column_names": ["order_id","customer_name","status","unit_price","category","order_date"]
      }
    ]
  }' | jq '.questions[]'
# Expected: 5 questions referencing the columns provided
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| No suggestions shown in UI | Chat already has messages | Clear chat with 🗑️ button |
| Suggestions are generic ("How many records?") | No tables discovered yet | Sync a connector first to populate `sense_tables` |
| `questions: []` from API | AI service down or no tables | Start AI service; ensure project has synced data |
| Suggestions don't change on clear | `handleClear` not re-fetching | Check `SenseChatPanel.handleClear` calls `GET /chat/suggestions` after clearing |

---

## Scenario 22: AI Chat — Markdown Rendering in Responses

**Phase:** AI Chat
**Features:** `react-markdown` for assistant messages — bold, italic, lists, code spans, fenced code blocks, tables, blockquotes; plain text for user messages
**Status:** ✅ Implemented
**Time:** ~5 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Library | `react-markdown` — converts markdown AST to React elements |
| Applied to | Assistant messages only — user messages use plain `<p>` (no parsing) |
| Prose styling | Tailwind `prose prose-sm dark:prose-invert` + custom overrides |
| Supported elements | `**bold**`, `*italic*`, `- list`, `1. numbered`, `` `code` ``, ` ```block``` `, `# heading`, `> blockquote`, `\| table \|` |
| Table styling | `[&_table]` selectors — bordered cells, sticky header bg, hover row highlight |
| Blockquote styling | Left border + italic muted text |
| Code block styling | `bg-background/60` background, rounded, monospace |
| Dark mode | `dark:prose-invert` inverts prose colours automatically |

---

### How to Test from the UI

#### Step 1 — Trigger a bulleted list response

> 🖱️ **Action:** Ask `Give me a summary of the data with bullet points`
>
> 🖥️ **On Screen:**
> - Real `<ul>` list items with bullets (not `- text` literally)
> - **Bold** text rendered (not `**text**`)
>
> ✅ **Expected:** Markdown renders as HTML — no raw symbols visible

#### Step 2 — Trigger a table response

> 🖱️ **Action:** Ask `Show me the columns of the test_orders table in a table format`
>
> 🖥️ **On Screen:**
> - A proper HTML table with bordered cells
> - Header row with light background
> - Rows with hover highlight
>
> ✅ **Expected:** Markdown `| col | type |` syntax renders as a styled table

#### Step 3 — Trigger a code span response

> 🖱️ **Action:** Ask `What SQL would I write to count orders by status?`
>
> ✅ **Expected:** SQL appears in styled code block (dark background, monospace font)
> ✅ **Expected:** NOT raw backtick strings visible

#### Step 4 — Verify user messages are NOT markdown-parsed

> 🖱️ **Action:** Type `**this should not be bold**` and send
>
> ✅ **Expected:** Your message bubble shows `**this should not be bold**` as literal text
> ✅ **Expected:** Only the AI response bubble uses markdown rendering

#### Step 5 — Dark mode rendering

> 🖱️ **Action:** Toggle dark mode (if available), observe chat
> ✅ **Expected:** Prose text colours invert correctly — no white-on-white or black-on-black text

---

### Supported Markdown Elements Reference

| Markdown syntax | Renders as | Notes |
|-----------------|------------|-------|
| `**bold**` | **bold** | `<strong>` |
| `*italic*` | *italic* | `<em>` |
| `- item` | bullet list | `<ul><li>` |
| `1. item` | numbered list | `<ol><li>` |
| `` `code` `` | `code span` | `<code>` with bg |
| ` ```sql\nSELECT...``` ` | code block | `<pre><code>` |
| `# Heading` | large heading | `<h1>` |
| `> quote` | blockquote | left border + italic |
| `\| col \| val \|` | table | bordered, hover rows |

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Raw `**bold**` visible in AI response | ReactMarkdown not rendering | Check `SenseChatPanel` — assistant path must use `<ReactMarkdown>`, not plain `<p>` |
| Table renders as raw `\|` characters | Markdown table in response but no table styling | Ensure `[&_table]` Tailwind classes are on the prose container |
| Bold text in user bubble | User messages incorrectly use `<ReactMarkdown>` | User messages must use `<p className="whitespace-pre-wrap">` only |
| Prose too dark in dark mode | `dark:prose-invert` missing | Check className on prose div includes `dark:prose-invert` |
| Code block background invisible | Tailwind purge removed `bg-background/60` | Add it to safelist or use inline style |

---

## Scenario 23: AI Chat — History Persistence (localStorage)

**Phase:** AI Chat
**Features:** `localStorage` keyed by `sense_chat_{projectId}` — survives panel close/reopen and page refresh; last 30 messages; multi-turn history sent to API; clear chat resets state
**Status:** ✅ Implemented
**Time:** ~5 min

### Implementation Notes

| Area | Detail |
|------|--------|
| Storage key | `sense_chat_{projectId}` — one key per project |
| Max messages stored | 30 (oldest trimmed: `messages.slice(-30)`) |
| Message shape stored | Full `Message` object including `queryType`, `evidence`, `sqlResult` |
| When written | On every `messages` state change (`useEffect`) |
| When read | On component mount (`useState` initialiser — runs once) |
| Multi-turn context | Last 6 `{role, content}` pairs sent as `history` to API (metadata stripped) |
| Clear | Removes `localStorage` key, resets state, reloads suggestions |
| Panel close/reopen | State re-initialised from `localStorage` — full thread visible |

---

### How to Test from the UI

#### Step 1 — Send 3 messages, close panel, reopen

1. Open chat → ask 3 different questions
2. Click **×** to close the panel
3. Click **Ask** to reopen it
>
> ✅ **Expected:** All 6 messages (3 user + 3 AI) are still visible in the correct order

#### Step 2 — Persist across page refresh

1. Ask 2 questions in the chat
2. Hard-refresh the browser page (Ctrl+Shift+R / Cmd+Shift+R)
3. Click **Ask** to reopen chat
>
> ✅ **Expected:** Messages restored exactly as before — same text, query type badges, evidence sections

#### Step 3 — Multi-project isolation

1. Open project A → ask a question
2. Open project B → open its chat
>
> ✅ **Expected:** Project B's chat is empty (separate `localStorage` key)
> ✅ **Expected:** Reopening project A chat shows its messages

#### Step 4 — Clear chat

> 🖱️ **Action:** Click 🗑️ trash icon in the chat header
>
> ✅ **Expected:** Messages cleared immediately
> ✅ **Expected:** Suggested questions reload
> ✅ **Expected:** `localStorage.getItem('sense_chat_<projectId>')` returns `null` (or `[]`)

#### Step 5 — Verify 30-message cap

> Ask 20+ questions — confirm older messages drop off when total exceeds 30 stored

---

### Step 1 — Verify localStorage content in browser console

```javascript
// Open browser DevTools → Console tab
// Replace with your actual project ID
const projectId = 'your-project-uuid';
const stored = JSON.parse(localStorage.getItem(`sense_chat_${projectId}`));
console.table(stored.map(m => ({ role: m.role, content: m.content.slice(0, 60), queryType: m.queryType })));
// Expected: table showing role/content/queryType for each message
```

---

### Step 2 — Verify multi-turn history is sent to API

```bash
# Simulate two turns — second uses context from first
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "question": "Tell me more about the first table",
    "history": [
      {"role": "user", "content": "What tables are in this project?"},
      {"role": "assistant", "content": "There is one table: test_orders with 42 records."}
    ]
  }' | jq '.answer'
# Expected: Answer specifically references "test_orders" from the prior turn context
```

---

### Step 3 — Verify clear removes localStorage entry

```javascript
// In browser console — before clear:
localStorage.getItem('sense_chat_your-project-uuid');
// → '[{"role":"user","content":"..."}...]'

// Click trash icon in chat panel

// After clear:
localStorage.getItem('sense_chat_your-project-uuid');
// → null
```

---

### Step 4 — Verify 30-message cap (API simulation)

```javascript
// In browser console — inject 35 messages
const key = 'sense_chat_your-project-uuid';
const msgs = Array.from({length: 35}, (_, i) => ({ role: i%2===0 ? 'user':'assistant', content: `msg ${i+1}` }));
localStorage.setItem(key, JSON.stringify(msgs));
// Reload page, open chat → should show only last 30 messages
// (messages 6–35, not 1–5)
```

---

### localStorage Schema

```typescript
// Key: `sense_chat_${projectId}`
// Value: JSON array of Message objects (up to 30)
type StoredMessage = {
  role: 'user' | 'assistant';
  content: string;
  queryType?: 'lookup' | 'aggregate' | 'explore';
  evidence?: any[];
  sqlResult?: any[] | null;
};
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Messages don't persist after refresh | `localStorage` blocked (incognito/private mode) | Use a normal browser session; `localStorage` is unavailable in strict private mode |
| Old messages lack badges | Messages stored before Scenario 19 enhancement | Expected — legacy `{role, content}` messages lack `queryType`; clear chat to reset |
| Messages from project A appear in project B | Wrong project ID used as key | Keys are `sense_chat_${projectId}` — verify projectId is unique per project |
| History context not working in follow-up | `history` array sends metadata to API | Fixed in Scenario 19 — only `{role, content}` pairs sent (metadata stripped before `history` array) |
| Chat grows beyond 30 messages | `slice(-30)` not applied | Check `useEffect` for `messages` persistence: `messages.slice(-30)` |

---

## Scenario 23a: Orbit Agent Integration — One-Click Setup

**Phase:** AI Chat + Agent
**Status:** ✅ Implemented
**Features:** One-click enable: auto-index to Qdrant → create Orbit data source → create Orbit agent → generate API key → store config; Settings UI with toggle, embed script, button label
**Prerequisites:** Qdrant running, vector connector configured, at least one synced table with records
**Time:** ~10 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| One-click endpoint | `POST /v1/sense/projects/:id/enable-ask-agent` | 5-step atomic setup: index records → upsert data source → create/update agent → generate API key → save config |
| Agent settings GET | `GET /v1/sense/projects/:id/agent-settings` | Returns `orbit_agent_id`, `ask_button_label`, `ask_button_enabled`, `orbit_api_key`, `orbit_api_key_id` |
| Agent settings PATCH | `PATCH /v1/sense/projects/:id/agent-settings` | Updates any agent setting fields in project config JSON |
| List agents | `GET /v1/sense/orbit-agents` | Lists all active Orbit agents for current user |
| Settings UI | Project → Settings tab → "AI Agent (Orbit)" card | Toggle, agent ID, API key, embed script, button label |
| Ask button | Project header | Only visible when `ask_button_enabled` is true; navigates to settings if agent not configured |
| Config storage | `sense_projects.config` JSON column | Stores all agent settings as JSON |
| Cosmos | `_scene.tsx` → Sense planet | Updated route `/sense`, 3 satellites (RAG, Dashboard AI, Schema Engine), connected to Orbit |

**One-click setup flow:**
```
User clicks toggle ON (first time)
  → POST /enable-ask-agent
    1. Index all project records into Qdrant (if not already indexed)
    2. Upsert Orbit data source (source_type='sense', collection=sense_<id>)
    3. Create Orbit agent with instructions for this project's data
    4. Generate orbit_<uuid> API key (hash stored in orbit_agent_api_keys)
    5. Save all IDs + key in sense_projects.config JSON
  ← Returns: { agent_id, agent_name, source_id, api_key, key_id }
```

---

### Step 1 — Navigate to Settings tab

> 🖥️ **On Screen:** Sense → project → **Settings** tab
> ✅ **Expected:** Below "Connectors" section, a new card titled **"AI Agent (Orbit)"** with a toggle switch

---

### Step 2 — Enable the Ask button (first-time setup)

> 🖱️ **Action:** Click the **toggle switch** to enable
> ✅ **Expected:**
> - Toggle shows spinner while processing (5-10 seconds)
> - Behind the scenes: records indexed, Orbit data source created, agent created, API key generated
> - Toggle turns violet (enabled)
> - Agent details appear below: Agent ID, API Key, Embed Script, Button Label

---

### Step 3 — Verify Ask button appears

> 🖱️ **Action:** Go back to **Overview** tab
> ✅ **Expected:** "Ask AI" button visible in the project header (top-right)
> 🖱️ **Action:** Click **"Ask AI"**
> ✅ **Expected:** Chat panel opens

---

### Step 4 — Verify agent created in Orbit

```bash
TOKEN="your-token"
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:4001/v1/sense/orbit-agents" \
  | jq '.agents[] | {id, name, status}'
# Expected: {"id":"<uuid>","name":"CSV Project Agent","status":"active"}
```

---

### Step 5 — Disable Ask button (toggle OFF)

> 🖱️ **Action:** Settings → toggle OFF
> ✅ **Expected:** Toggle turns grey; Ask button disappears from header
> ✅ **Expected:** Agent still exists in Orbit (not deleted — only button visibility toggled)

---

### Step 6 — Re-enable (no re-setup needed)

> 🖱️ **Action:** Toggle ON again
> ✅ **Expected:** Instant toggle (no spinner) — agent already configured, just restores visibility

---

### Step 7 — Customize button label

> 🖱️ **Action:** In agent settings, change "Button Label" from "Ask AI" to "Ask about data"
> 🖱️ **Action:** Click **Save** next to the label input
> ✅ **Expected:** The Ask button in the header now shows "Ask about data"

---

### Step 8 — Copy embed script

> 🖥️ **On Screen:** Settings → Agent section → Embed Script
> ✅ **Expected:** A `<script>` tag with `data-agent-id`, `data-api-key`, `data-title`
> 🖱️ **Action:** Copy the script and paste into any HTML page
> ✅ **Expected:** An embedded chat widget appears on that page (uses Orbit embed)

---

### Step 9 — Verify Cosmos visualization

> 🖱️ **Action:** Navigate to **Cosmos** page
> ✅ **Expected:** Sense planet shows with:
> - Route: `/sense` (not `/wisdom`)
> - 3 satellites: RAG Engine, Dashboard AI, Schema Engine
> - Connected to Orbit (line labeled "Agent Bridge")
> - Connected to Connectors (line labeled "Data Sources")

---

### Step 10 — API verification

```bash
# Get agent settings
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/agent-settings" | jq .
# Expected:
# {
#   "orbit_agent_id": "<uuid>",
#   "ask_button_label": "Ask AI",
#   "ask_button_enabled": true,
#   "orbit_api_key": "orbit_<48chars>",
#   "orbit_api_key_id": "<uuid>"
# }

# Disable
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID/agent-settings" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"ask_button_enabled": false}' | jq .
# Expected: {"success": true}

# Re-enable
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID/agent-settings" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"ask_button_enabled": true}' | jq .
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Toggle spinner never stops | Qdrant not running or vector connector missing | Start Qdrant + configure Vector Connector in Settings |
| Ask button not visible after enable | `ask_button_enabled` is false | Check Settings → toggle is ON |
| Ask button opens Settings instead of chat | `orbit_agent_id` empty | The one-click setup didn't complete — check API logs |
| "No LLM configured" in chat | OpenAI key not set | Add key in Settings → LLM Connector |
| Agent not in Orbit agents list | Wrong user | Confirm login as `siddhrajsinh.atodaria@gruve.ai` |
| Embed script doesn't work | API URL wrong | Check `data-api-url` in the script matches your API server URL |

---

## Scenario 24: ER Diagram — Table Nodes & FK Arrows

**Phase:** Relationship Intelligence
**Features:** SVG ER diagram, table nodes with PK/FK column badges, confidence-colored FK arrows
**Requires:** At least two tables with a detected FK relationship (Scenarios 2 + 8)
**Time:** ~5 min

### Implementation Notes

The ER diagram is a fully client-rendered SVG component (`ERDiagram.tsx`). Data comes from a single API call that returns pre-computed node positions and edges:

**API route:** `GET /v1/sense/projects/:id/er-diagram`

**Response shape:**
```json
{
  "nodes": [
    {
      "id": "uuid",
      "name": "test_orders",
      "record_count": 3,
      "x": 0, "y": 0,
      "columns": [
        { "name": "order_id", "is_primary_key": 1, "is_foreign_key": 0 },
        { "name": "customer_id", "is_primary_key": 0, "is_foreign_key": 1 }
      ]
    }
  ],
  "edges": [
    {
      "id": "uuid",
      "fromTableId": "uuid",
      "fromColumnName": "customer_id",
      "toTableId": "uuid",
      "toColumnName": "customer_id",
      "confidence": 0.9,
      "source": "heuristic"
    }
  ]
}
```

**Visual encoding:**
| Element | Appearance |
|---------|------------|
| Node header | Violet (#7c3aed) with table name |
| PK column | Amber `PK` badge |
| FK column | Blue `FK` badge |
| High-confidence edge (≥ 0.85) | Solid green bezier curve |
| Low-confidence edge (< 0.85) | Solid amber bezier curve |
| Very low-confidence edge (< 0.8) | Dashed amber bezier curve |
| Record count | Small grey text below each node |

### Step 1 — Switch to ER Diagram view

> 🖥️ **On Screen:** Your project page → **Data** tab
> 🖱️ **Action:** Look for the two-button toggle at the top right of the data panel (`Tables` / `ER Diagram`)
> 🖱️ **Action:** Click **ER Diagram**
> ✅ **Expected:** The table list disappears; an SVG canvas appears with rectangular node boxes

### Step 2 — Inspect nodes

> ✅ **Expected:** Each table appears as a node with:
>   - Violet header showing the table name
>   - Rows for each column (up to 6 visible — "+ N more" shown if truncated)
>   - `PK` badge (amber) on the primary key column
>   - `FK` badge (blue) on any foreign key column
>   - Record count in small grey text below the node
>
> 🔍 **For `test_orders`:** `order_id` → `PK` badge; `customer_id` → `FK` badge
> 🔍 **For `test_customers`:** `customer_id` → `PK` badge

### Step 3 — Inspect FK arrow

> ✅ **Expected:** A bezier curve from the `customer_id` row in `test_orders` to `test_customers`
> ✅ **Expected:** Arrow is **green** (confidence ≥ 0.85 from heuristic detection)
> ✅ **Expected:** Arrow is **solid** (not dashed, confidence ≥ 0.8)

### Step 4 — Switch back

> 🖱️ **Action:** Click **Tables** in the toggle
> ✅ **Expected:** Table list view returns; ER canvas is unmounted

### Step 5 — API verification

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/er-diagram" \
  | jq '{
      node_count: (.nodes | length),
      edge_count: (.edges | length),
      first_edge: .edges[0] | {from: .fromColumnName, confidence}
    }'
# Expected:
# {
#   "node_count": 2,
#   "edge_count": 1,
#   "first_edge": { "from": "customer_id", "confidence": 0.9 }
# }
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| "No relationships detected yet" message | No FK in `sense_relationships` | Run Scenario 8 first to detect relationships |
| Arrow is amber/dashed | Confidence below 0.85 / 0.8 | Expected for AI-inferred relationships; use manual add (Scenario 9) to set confidence = 1.0 |
| Node shows "+ 3 more" | Table has > 6 columns | Normal truncation — all columns are in API response |
| SVG is empty | Er-diagram endpoint error | Check API logs; verify `sense_relationships` has rows |

---

## Scenario 25: Record Drill-Down — Click to Open Drawer

**Phase:** Relationship Intelligence
**Features:** `RecordDrawer` component, slide-in panel, fields key-value display
**Requires:** At least one table with synced records
**Time:** ~5 min

### Implementation Notes

Clicking any record row in the Data tab's Records Preview sets `selectedRecordId` in project page state. The `<RecordDrawer>` component is mounted whenever `selectedRecordId` is non-null. On mount it calls:

**API route:** `GET /v1/sense/projects/:id/records/:recordId/related`

This returns both the record's own fields (from `sense_records.data`) and any FK-linked related records. The "Fields" section in the drawer renders all keys from `JSON.parse(data)` except those starting with `_`.

**Drawer anatomy:**
```
┌─────────────────────────────┐
│  [table name] · [record id] │  ← header
│              [× close]      │
├─────────────────────────────┤
│  Fields                     │
│  order_id      ORD-001      │
│  customer_id   CUST-001     │
│  product       Widget A     │
│  amount        99.99        │
│  status        shipped      │
├─────────────────────────────┤
│  Related Records            │
│  > test_customers  1        │  ← collapsible (Scenario 26)
└─────────────────────────────┘
```

### Step 1 — Open a record drawer

> 🖥️ **On Screen:** Project page → **Data** tab → select `test_orders` in the left table list
> ✅ **Expected:** A "Records Preview" panel shows up to 20 records as a table
> 🖱️ **Action:** Click on any record row (the entire row is clickable)
> ✅ **Expected:** A slide-in drawer appears from the right side of the screen

### Step 2 — Inspect the Fields section

> ✅ **Expected:** Section header "Fields" with all column name → value pairs
> ✅ **Expected:** Internal `_record_id` key is **not** shown (filtered by `_`-prefix rule)
> ✅ **Expected:** Null values shown as italic grey "null"
> ✅ **Expected:** Long string values are truncated with ellipsis

### Step 3 — Close with the × button

> 🖱️ **Action:** Click the **×** button in the drawer header
> ✅ **Expected:** Drawer slides closed; `selectedRecordId` is cleared

### Step 4 — Close with Escape key

> 🖱️ **Action:** Open any record drawer, then press **Escape**
> ✅ **Expected:** Drawer closes immediately (keyboard handler registered on mount)

### Step 5 — Click a different record

> 🖱️ **Action:** With no drawer open, click a different row
> ✅ **Expected:** Fresh drawer opens with the new record's data (no stale data from previous open)

### Step 6 — API verification

```bash
# Get any record ID from the records list
RECORD_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables/$TABLE_ID/records?limit=1" \
  | jq -r '.rows[0]._record_id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records/$RECORD_ID/related" \
  | jq '{record_keys: (.record | keys), related_tables: [.related[].table_name]}'
# Expected:
# {
#   "record_keys": ["order_id","customer_id","product","amount","status"],
#   "related_tables": ["test_customers"]
# }
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Clicking row does nothing | Wrong tab (not Records Preview section) | Scroll down to "Records Preview" panel; rows there are clickable |
| Drawer opens but "Fields" is empty | Record `data` column is not valid JSON | Check `sense_records.data` in SQLite |
| Drawer shows loading spinner indefinitely | Related endpoint error | Check API logs for the `/records/:id/related` route |
| `_record_id` shows up as a field | Bug in field filter | Report — the filter `key.startsWith('_')` should exclude it |

---

## Scenario 26: Related Records — Follow FK Graph

**Phase:** Relationship Intelligence
**Features:** Outgoing FK traversal (order → customer), incoming FK traversal (customer ← all orders)
**Requires:** Two tables + FK relationship (Scenarios 2, 8, 25)
**Time:** ~5 min

### Implementation Notes

The `GET /records/:recordId/related` endpoint performs bidirectional FK traversal:

**Outgoing:** For each `sense_relationships` where `from_table_id = this_record's table`:
- Find the FK column value in this record's `data`
- Query `sense_records` in the target table WHERE `json_extract(data, '$.target_col') = fk_value`

**Incoming:** For each `sense_relationships` where `to_table_id = this_record's table`:
- Find this record's PK value
- Query `sense_records` in the source table WHERE `json_extract(data, '$.fk_col') = pk_value`

**Response shape:**
```json
{
  "record": { "order_id": "ORD-001", "customer_id": "CUST-001", ... },
  "related": [
    {
      "table_name": "test_customers",
      "table_id": "uuid",
      "direction": "outgoing",
      "records": [
        { "customer_id": "CUST-001", "name": "Alice Johnson", "email": "alice@example.com" }
      ]
    }
  ]
}
```

In `RecordDrawer`, each related table entry shows as an expandable row with the table name and record count.

### Step 1 — Open an order record and check related customer

> 🖥️ **On Screen:** Data tab → select `test_orders` table → Records Preview
> 🖱️ **Action:** Click on the row for `ORD-001` (order with `customer_id = CUST-001`)
> ✅ **Expected:** Drawer opens showing Fields section
> ✅ **Expected:** Below Fields, a "Related Records" section shows `test_customers  1`

### Step 2 — Verify related records count matches

> ✅ **Expected:** The count next to `test_customers` is **1** (one matching customer)
> ✅ **Expected:** Click the row to expand and see `name: Alice Johnson`

### Step 3 — Open a customer record and check incoming orders

> 🖱️ **Action:** Close the order drawer
> 🖱️ **Action:** Switch to `test_customers` table → click on `Alice Johnson`'s row
> ✅ **Expected:** Drawer opens for Alice's customer record
> ✅ **Expected:** "Related Records" section shows `test_orders  2` (ORD-001 and ORD-003 belong to CUST-001)

### Step 4 — API verification (outgoing FK)

```bash
# Use an order record ID
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records/$ORDER_RECORD_ID/related" \
  | jq '.related[] | {table: .table_name, direction, count: (.records | length)}'
# Expected:
# { "table": "test_customers", "direction": "outgoing", "count": 1 }
```

### Step 5 — API verification (incoming FK)

```bash
# Use a customer record ID (Alice = CUST-001)
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records/$CUSTOMER_RECORD_ID/related" \
  | jq '.related[] | {table: .table_name, direction, count: (.records | length)}'
# Expected:
# { "table": "test_orders", "direction": "incoming", "count": 2 }
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| "Related Records" section not shown | No FK relationships detected | Run Scenario 8 first |
| Count shows 0 even though FK exists | FK value mismatch (type cast) | Check that `customer_id` in orders matches exactly what's in customers (`CUST-001` not `cust-001`) |
| Only outgoing, no incoming | Relationship is stored in one direction only | Verify `sense_relationships` has an entry where `to_table_id` matches the customer table |

---

## Scenario 27: Data Quality Scores per Column

**Phase:** Relationship Intelligence
**Features:** Per-column completeness %, color-coded Fill% in schema table, runtime null-ratio calculation
**Requires:** At least one synced table
**Time:** ~5 min

### Implementation Notes

Quality scores come from **two sources** in Sense:

**Source 1 — Stored completeness (schema table UI):**
The column schema panel in the Data tab shows `col.completeness_pct` stored in `sense_columns`. This is computed during sync from the initial sample and persisted. It powers the "Fill %" column in the schema table (green ≥ 80%, yellow 50–79%, red < 50%).

**Source 2 — Runtime quality endpoint:**
`GET /v1/sense/projects/:id/tables/:tableId/quality` recalculates completeness live from `sense_records` at query time. Useful for verifying current state after partial uploads.

**Response shape (after fix):**
```json
{
  "totalRecords": 3,
  "completeness": 100,
  "score": 100,
  "columnScores": {
    "order_id": 1.0,
    "customer_id": 1.0,
    "product": 1.0,
    "amount": 1.0,
    "status": 1.0
  },
  "columns": [
    { "name": "order_id",    "completeness": 100, "score": 1.0 },
    { "name": "customer_id", "completeness": 100, "score": 1.0 },
    { "name": "product",     "completeness": 100, "score": 1.0 },
    { "name": "amount",      "completeness": 100, "score": 1.0 },
    { "name": "status",      "completeness": 100, "score": 1.0 }
  ]
}
```

**Color coding in schema table:**
| Fill % | Color | Threshold |
|--------|-------|-----------|
| Green | `text-green-500` | ≥ 80% |
| Yellow | `text-yellow-500` | 50–79% |
| Red (destructive) | `text-destructive` | < 50% |

### Step 1 — View Fill % in the schema table (UI)

> 🖥️ **On Screen:** Project page → **Data** tab → select `test_orders` in table list
> ✅ **Expected:** Right panel shows "Column Schema" table
> ✅ **Expected:** Far-right column is labeled **Fill %**
> ✅ **Expected:** All rows show **100%** in green (test data has no nulls)

### Step 2 — Understand the color coding

> 🔬 **Test:** The color thresholds visible in the schema table are:
>   - **Green** — ≥ 80% (good coverage)
>   - **Yellow** — 50–79% (moderate gaps)
>   - **Red** — < 50% (critical data quality issue)

### Step 3 — API: get quality for test_orders (perfect data)

```bash
TABLE_ID="your-test_orders-table-uuid"

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables/$TABLE_ID/quality" \
  | jq '{total: .totalRecords, overall_pct: .completeness, columns: [.columns[] | {name, completeness}]}'
# Expected:
# {
#   "total": 3,
#   "overall_pct": 100,
#   "columns": [
#     { "name": "order_id",    "completeness": 100 },
#     { "name": "customer_id", "completeness": 100 },
#     { "name": "product",     "completeness": 100 },
#     { "name": "amount",      "completeness": 100 },
#     { "name": "status",      "completeness": 100 }
#   ]
# }
```

### Step 4 — Upload partial data and re-check quality

Upload a CSV with some null values to a fresh connector:

```bash
# partial_quality_test.csv
cat > /tmp/partial_quality_test.csv << 'EOF'
order_id,customer_id,product,amount,status
ORD-010,CUST-001,Widget A,99.99,shipped
ORD-011,,Widget B,,pending
ORD-012,CUST-003,,149.00,
EOF

# Upload to the project (use Scenario 2 steps to create connector + upload)
# Then check quality on that table:
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables/$PARTIAL_TABLE_ID/quality" \
  | jq '.columns[] | select(.completeness < 100) | {name, completeness}'
# Expected output (columns with gaps):
# { "name": "customer_id", "completeness": 67 }
# { "name": "amount",      "completeness": 67 }
# { "name": "product",     "completeness": 67 }
# { "name": "status",      "completeness": 67 }
```

### Step 5 — Check columnScores format (object)

The endpoint also returns the raw `columnScores` object for programmatic use:

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables/$TABLE_ID/quality" \
  | jq '.columnScores'
# Expected:
# {
#   "order_id": 1,
#   "customer_id": 1,
#   "product": 1,
#   "amount": 1,
#   "status": 1
# }
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Fill % column missing in schema table | `completeness_pct` not set on columns | Trigger a re-sync so the schema enrichment step recalculates it |
| Quality endpoint returns `columns: []` | No rows in `sense_columns` for that table | Re-run schema discovery (sync the connector again) |
| Score is 100 even with nulls | Empty string `""` not counted as null | The query treats both `NULL` and `""` as gaps — check that your nulls are actual SQL NULLs, not space strings |
| Score is 0 for all columns | `totalRecords = 0` | Sync data first before calling quality endpoint |

---

## Scenario 28: Cross-Table Search

**Phase:** Relationship Intelligence
**Features:** LIKE search across all `sense_records.data` in a project, results grouped by table, max 5 matches per table
**Time:** ~5 min

### Implementation Notes

**API route:** `GET /v1/sense/projects/:id/search?q=<term>&tables=<csv-of-table-names>`

The search uses SQLite `LIKE '%term%'` against the raw `data` JSON string. This catches any value in any field of any record. Results are grouped per table, with up to 5 matching records each.

**Response shape:**
```json
{
  "results": [
    {
      "tableName": "test_customers",
      "records": [
        { "customer_id": "CUST-001", "name": "Alice Johnson", "email": "alice@example.com", "_record_id": "uuid" }
      ]
    },
    {
      "tableName": "test_orders",
      "records": [
        { "order_id": "ORD-001", "customer_id": "CUST-001", ... },
        { "order_id": "ORD-003", "customer_id": "CUST-001", ... }
      ]
    }
  ],
  "query": "Alice"
}
```

> ⚠️ **Field name note:** The response key is `tableName` (camelCase), not `table_name`.

**Optional filter:** `?tables=test_orders,test_customers` restricts search to specific tables.

**UI location:** Data tab → search bar at the top of the records panel. Results replace the table list view while a query is active.

### Step 1 — Search via UI

> 🖥️ **On Screen:** Project detail → **Data** tab
> ✅ **Expected:** Search bar visible at the top of the data panel (placeholder: "Search across all tables…")
> 🖱️ **Action:** Type `Alice` and press Enter (or wait for debounce)
> ✅ **Expected:** Results appear grouped by table:
>   - **test_customers** — 1 result: Alice Johnson
>   - **test_orders** — 2 results: ORD-001, ORD-003
> 🖱️ **Action:** Clear the search box
> ✅ **Expected:** Normal table list view returns

### Step 2 — Search for a status value

> 🖱️ **Action:** Type `shipped` in the search bar
> ✅ **Expected:** Results show all orders with `"status":"shipped"` in their JSON

### Step 3 — API: search across all tables

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/search?q=shipped" \
  | jq '.results[] | {table: .tableName, count: (.records | length)}'
# Expected: {"table": "test_orders", "count": 3}
```

### Step 4 — API: search in specific table only

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/search?q=CUST-001&tables=test_orders" \
  | jq '.results[0].records | length'
# Expected: 2 (orders for CUST-001 — ORD-001 and ORD-003)
```

### Step 5 — API: term not found

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/search?q=xyznotfound999" \
  | jq '.results'
# Expected: []
```

### Step 6 — API: empty query returns empty

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/search" \
  | jq '.results'
# Expected: []
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Search returns nothing for a value you can see in records | Case sensitivity | SQLite LIKE is case-insensitive for ASCII; try lowercase |
| Only 5 results per table | Hardcoded `LIMIT 5` per table | Expected — use more specific queries to narrow results |
| `?tables=` filter doesn't work | Wrong table name (typo) | Check exact table name from `/v1/sense/projects/$PROJECT_ID/tables` |

---

## Scenario 29: Audit Log — Action Tracking

**Phase:** Enterprise
**Features:** `writeSenseAudit()`, `sense_audit_log` table, all auditable action types
**Time:** ~5 min

### Implementation Notes

The audit log records user actions automatically via `writeSenseAudit()` in `apps/api/src/services/sense/audit.ts`. It is written:
- After every connector sync start
- After dashboard creation
- After share link creation and revocation
- After PDF export

**API route:** `GET /v1/sense/projects/:id/audit?limit=<n>`

**DB table:** `sense_audit_log` — fields: `id`, `project_id`, `user_id`, `action`, `entity_type`, `entity_id`, `metadata`, `created_at`

**Response shape:**
```json
{
  "log": [
    {
      "id": "uuid",
      "project_id": "uuid",
      "user_id": "00000000-0000-0000-0000-000000000002",
      "action": "sync.started",
      "entity_type": "connector",
      "entity_id": "connector-uuid",
      "metadata": "{}",
      "created_at": "2026-03-24 10:30:00"
    }
  ]
}
```

> ⚠️ **Field name note:** The response key is `log` (not `logs`).

**All action strings:**

| Action | Trigger |
|--------|---------|
| `sync.started` | Connector sync begins |
| `dashboard.created` | AI or manual dashboard created |
| `share.created` | Share link generated |
| `share.revoked` | Share link deleted |
| `data.exported` | PDF export completed |

### Step 1 — Trigger auditable actions (UI)

Perform each of these in the UI to generate audit entries:

> 🖱️ **Action 1:** Sync a connector — go to Overview tab → connector card → **Sync Now**
> 🖱️ **Action 2:** Generate a dashboard — Dashboards tab → **AI Generate**
> 🖱️ **Action 3:** Create a share link — open dashboard → **Share** button
> 🖱️ **Action 4:** Export PDF — open dashboard → **Export PDF** button

### Step 2 — View audit log via API

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit?limit=20" \
  | jq '.log[] | {action, entity_type, created_at}'
# Expected entries:
# {"action": "sync.started", "entity_type": "connector", "created_at": "..."}
# {"action": "dashboard.created", "entity_type": "dashboard", "created_at": "..."}
# {"action": "share.created", "entity_type": "dashboard", "created_at": "..."}
# {"action": "data.exported", "entity_type": "dashboard", "created_at": "..."}
```

### Step 3 — Verify correct user ID logged

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit" \
  | jq '.log[0].user_id'
# Expected: "00000000-0000-0000-0000-000000000002"
```

### Step 4 — Verify audit log ordering (newest first)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit?limit=5" \
  | jq '[.log[].action]'
# Expected: most recent action first (reverse chronological order)
```

### Step 5 — Unique action types

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit?limit=100" \
  | jq '[.log[].action] | unique | sort'
# Expected: includes "sync.started", "dashboard.created", "share.created", "data.exported"
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Audit log empty | Actions performed before Phase 8 schema initialized | Check `sense_audit_log` table exists; restart API to run migrations |
| `sync.started` missing | Sync route does not call `writeSenseAudit` | Verify `apps/api/src/routes/sense.ts` sync handler calls `writeSenseAudit` |
| Wrong user ID in logs | Different user session | Confirm login with `siddhrajsinh.atodaria@gruve.ai` |

---

## Scenario 30: Dashboard Share Link — Create, Copy, Revoke

**Phase:** Enterprise
**Features:** Share token generation, copy-to-clipboard UI, revoke, audit log entries
**Time:** ~5 min

### Implementation Notes

**Create share:** `POST /v1/sense/projects/:id/dashboards/:dashId/share`
- Generates a 32-char hex token (UUID without dashes)
- Stores in `sense_dashboards.share_token` + sets `share_enabled = 1`
- Returns `{ token, shareUrl }` (not `shareToken`)

**Revoke share:** `DELETE /v1/sense/projects/:id/dashboards/:dashId/share`
- Sets `share_enabled = 0`, clears `share_token`
- Returns `{ revoked: true }` (not `{ ok: true }`)

Both operations write to the audit log (`share.created` / `share.revoked`).

**Public URL format:** `http://localhost:3001/sense/share/<token>`

**UI location:** Dashboard viewer header — **Share** button (Link icon). Clicking shows a text field with the URL and a copy button. A **Revoke** button appears when a link is active.

### Step 1 — Create share link via UI

> 🖥️ **On Screen:** Open any dashboard in the dashboard viewer
> 🖱️ **Action:** Click the **Share** button (link icon) in the header
> ✅ **Expected:** A URL input box appears below the header with the full share URL
> ✅ **Expected:** URL format: `http://localhost:3001/sense/share/<32-char-hex>`

### Step 2 — Copy the URL

> 🖱️ **Action:** Click the **Copy** icon (clipboard icon) next to the URL
> ✅ **Expected:** Icon changes to a checkmark ✓ for ~2 seconds
> ✅ **Expected:** URL is now in your clipboard

### Step 3 — Open in incognito (verify no auth required)

> 🖱️ **Action:** Paste the URL into a private/incognito browser window
> ✅ **Expected:** Dashboard page loads WITHOUT any login prompt
> ✅ **Expected:** All KPI tiles, charts, and tables render with real data

### Step 4 — API: create share link

```bash
SHARE_RESPONSE=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}')

echo $SHARE_RESPONSE | jq '{token: .token, shareUrl: .shareUrl}'
# Expected:
# {
#   "token": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4",
#   "shareUrl": "http://localhost:3001/sense/share/a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4"
# }

SHARE_TOKEN=$(echo $SHARE_RESPONSE | jq -r '.token')
```

### Step 5 — API: access public dashboard (no auth)

```bash
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" \
  | jq '{name: .dashboard.name, components: (.components | length)}'
# Expected: {"name": "<dashboard name>", "components": <N>}
```

### Step 6 — Revoke share link via UI

> 🖱️ **Action:** Click **Revoke** next to the share URL box
> ✅ **Expected:** URL box disappears; **Share** button returns to its original state

### Step 7 — API: revoke share link

```bash
curl -s -X DELETE \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN" | jq .
# Expected: {"revoked": true}
```

### Step 8 — Verify revoked token is blocked

```bash
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" | jq .error
# Expected: "Dashboard not found or share revoked"
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Share button not visible | Dashboard not saved yet | Dashboard must exist first — run Scenario 14 |
| URL shows 404 on open | Share not enabled on DB | Check `sense_dashboards.share_enabled = 1` and `share_token IS NOT NULL` |
| Revoke returns `{ok: true}` instead of `{revoked: true}` | Outdated doc | API returns `{revoked: true}` — this is correct |

---

## Scenario 31: Public Share Page — Renders Live Charts

**Phase:** Enterprise
**Features:** `/sense/share/[token]` Next.js page, two-endpoint data loading, recharts without auth
**Requires:** Scenario 30 (active share link)
**Time:** ~10 min

### Implementation Notes

The public share page at `http://localhost:3001/sense/share/<token>` is a Next.js page at `apps/web/src/app/sense/share/[token]/page.tsx`. It is outside the `(app)` layout group, so it renders without the authenticated shell (no sidebar, no login required).

**Two API calls the page makes (both unauthenticated):**

1. `GET /v1/sense/share/:token` — Returns dashboard metadata + component list
2. `GET /v1/sense/share/:token/data` — Returns resolved data for every component (KPI values, chart rows, table rows, insight text)

**Page layout:**
```
┌─────────────────────────────────────────────┐
│  Gruveon Sense    Dashboard Name            │  ← header
├─────────────────────────────────────────────┤
│  [KPI] [KPI] [KPI]                          │  ← KPI row
│  [Chart]         [Chart]                    │  ← charts
│  [Table]                                    │  ← tables
│  [AI Insight]                               │  ← insight
├─────────────────────────────────────────────┤
│  Powered by Gruveon Sense                   │  ← footer
└─────────────────────────────────────────────┘
```

### Step 1 — Get the active share token

```bash
SHARE_TOKEN=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.token')
echo "SHARE_TOKEN=$SHARE_TOKEN"
```

### Step 2 — Verify metadata endpoint (no auth)

```bash
# No Authorization header!
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" \
  | jq '{
      dashboard_name: .dashboard.name,
      project_name: .dashboard.project_name,
      component_count: (.components | length)
    }'
# Expected:
# { "dashboard_name": "...", "project_name": "Order Analytics", "component_count": N }
```

### Step 3 — Verify batch data endpoint (no auth)

```bash
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN/data" \
  | jq '.componentData[] | {id, has_data: (.data != null)}'
# Expected: all components show has_data: true
# (dividers and empty tables may show false)
```

### Step 4 — Verify page in browser (incognito)

> 🖥️ **On Screen:** Open `http://localhost:3001/sense/share/<token>` in an **incognito** window
> ✅ **Expected:** Page loads WITHOUT any login redirect
> ✅ **Expected:** Dashboard name visible in the header
> ✅ **Expected:** KPI tiles show real numbers (not 0 or "—")
> ✅ **Expected:** Charts render as interactive recharts (BarChart, LineChart, PieChart — hover shows tooltip)
> ✅ **Expected:** Table component shows real data rows
> ✅ **Expected:** AI Insight card shows generated text
> ✅ **Expected:** Footer text "Powered by Gruveon Sense" visible at bottom

### Step 5 — Verify charts are interactive

> 🖱️ **Action:** Hover over a bar in the bar chart
> ✅ **Expected:** Tooltip appears showing the label and value
> 🖱️ **Action:** Click a pie slice
> ✅ **Expected:** Slice highlights (recharts default behavior)

### Step 6 — Verify revoked token shows error page

```bash
# Revoke the token
curl -s -X DELETE \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN"

# Try to access revoked token
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" | jq .error
# Expected: "Dashboard not found or share revoked"
```

> 🖥️ **On Screen:** Refresh the share page after revoking
> ✅ **Expected:** Error page with AlertCircle icon and "Dashboard not found or link has been revoked" message

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Page redirects to `/login` | Token expired or in auth-protected route | Verify the share page is at `/sense/share/` (NOT `/(app)/sense/share/`) |
| KPI shows 0 when data exists | `table_name` in component config doesn't match | Check config.table_name via `/components/:id` endpoint |
| Charts render as grey boxes | AI service down when insight was fetched | Insight fallback shows "AI insight generation temporarily unavailable" — charts should still work |

---

## Scenario 32: PDF Export — Download Dashboard

**Phase:** Enterprise
**Features:** `POST /export/pdf`, Python AI service generates PDF, browser download trigger
**Prerequisites:** AI service running at port 8001 with `/sense/export-pdf` endpoint
**Time:** ~5 min

### Implementation Notes

The PDF export is a two-step flow:

1. **API Gateway** (`POST /v1/sense/projects/:id/dashboards/:dashId/export/pdf`):
   - Fetches all dashboard components + resolves their live data
   - POSTs the full payload to `http://localhost:8001/sense/export-pdf`
   - Streams the returned PDF bytes to the browser with `Content-Disposition: attachment`

2. **AI Service** (`/sense/export-pdf`):
   - Receives `{ dashboard_name, project_name, components, generated_at }`
   - Each component includes `data` (resolved KPI values, chart rows, table rows)
   - Returns a binary PDF response

**UI location:** Dashboard viewer header → **Export PDF** button (Download icon). Clicking immediately fires the request; the browser download dialog opens when bytes arrive.

**Filename format:** `<dashboard-name-with-dashes>.pdf` (spaces replaced with hyphens)

### Step 1 — Export via UI

> 🖥️ **On Screen:** Open a dashboard with data (after completing Scenarios 2 + 14)
> 🖱️ **Action:** Click **Export PDF** (Download icon in dashboard header)
> ✅ **Expected:** Button shows loading spinner for 3–10 seconds (depending on data volume)
> ✅ **Expected:** Browser download dialog opens — file named `<Dashboard-Name>.pdf`
> ✅ **Expected:** Audit log entry `data.exported` written automatically

### Step 2 — Export via API

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/export/pdf" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' \
  --output dashboard_export.pdf && file dashboard_export.pdf
# Expected: "dashboard_export.pdf: PDF document, version 1.x"
```

### Step 3 — Verify audit log entry for export

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit" \
  | jq '.log[] | select(.action == "data.exported") | {action, entity_type, entity_id}'
# Expected:
# {"action": "data.exported", "entity_type": "dashboard", "entity_id": "<DASHBOARD_ID>"}
```

### Step 4 — Verify PDF contents

Open the downloaded PDF. It should contain:
- Dashboard name and project name as title
- Generated timestamp
- KPI values as text
- Chart data as tables (since PDF can't render interactive recharts)
- Table component data rows
- AI insight text

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `{"error": "PDF generation failed"}` | AI service down or `/sense/export-pdf` endpoint missing | Verify Python AI service is running: `curl http://localhost:8001/health` |
| Empty PDF | Components have no resolved data | Sync data first; confirm `/components/:id/data` returns data |
| Download shows binary garbage in browser | Missing `Content-Disposition` header | API sets this header — check the response headers |
| Request times out | Large dashboard with many components | The endpoint has a 30s timeout to AI service; reduce component count |

---

## Scenario 33: Data Catalog — Search Tables & Columns

**Phase:** Enterprise
**Features:** Cross-project search of all user's tables and columns by name/description
**Time:** ~5 min

### Implementation Notes

**API route:** `GET /v1/sense/catalog?q=<term>&type=<all|table|column>`

- With no `q`: returns all tables (no columns) as a summary listing
- With `q`: searches `sense_tables` (name, display_name, description) AND `sense_columns` (name, display_name, description) LIKE `%q%`
- `type=table` — only table results; `type=column` — only column results

**Response shape:**
```json
{
  "tables": [
    {
      "id": "uuid",
      "name": "test_orders",
      "display_name": "Test Orders",
      "description": "...",
      "record_count": 8,
      "project_name": "Order Analytics",
      "project_id": "uuid",
      "connector_name": "Orders CSV"
    }
  ],
  "columns": [
    {
      "name": "customer_id",
      "display_name": "Customer ID",
      "description": "...",
      "data_type": "string",
      "table_name": "test_orders",
      "table_id": "uuid",
      "project_name": "Order Analytics",
      "project_id": "uuid"
    }
  ]
}
```

> ⚠️ **Field name note:** Response keys are `tables` and `columns` (not `results`).

**UI:** The data catalog is accessible from the main `/sense` page — look for a **Catalog** or **Data Catalog** link. The UI shows two tabs: Tables and Columns.

### Step 1 — Open catalog in UI

> 🖥️ **On Screen:** Navigate to `http://localhost:3001/sense/catalog`
> ✅ **Expected:** Page with a search bar and a list of all tables across all your projects

### Step 2 — Browse without search

> ✅ **Expected:** All tables from all your Sense projects are listed
> ✅ **Expected:** Each row shows: project name, connector name, table name, record count

### Step 3 — Search for a table by name

> 🖱️ **Action:** Type `orders` in the search bar
> ✅ **Expected:** `test_orders` appears in the **Tables** section
> ✅ **Expected:** Shows `project_name: Order Analytics`, `record_count: 8`

### Step 4 — Search for a column

> 🖱️ **Action:** Type `customer_id` in the search bar
> ✅ **Expected:** Column result appears: `customer_id` in `test_orders` with `data_type: string`

### Step 5 — Filter to columns only

> 🖱️ **Action:** Select **Columns** tab (or `type=column` filter)
> ✅ **Expected:** Only column results shown — no table-level entries

### Step 6 — API: search tables

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/catalog?q=orders" \
  | jq '.tables[] | {name, project_name, record_count}'
# Expected: {"name": "test_orders", "project_name": "Order Analytics", "record_count": 8}
```

### Step 7 — API: search columns

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/catalog?q=customer&type=column" \
  | jq '.columns[] | {name, table_name, data_type}'
# Expected: {"name": "customer_id", "table_name": "test_orders", "data_type": "string"}
```

### Step 8 — API: browse all (no query)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/catalog" \
  | jq '{table_count: (.tables | length), column_count: (.columns | length)}'
# Expected: {"table_count": 2, "column_count": 0}  (no q = tables only)
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| No tables in catalog | User_id mismatch | All tables belong to `user_id` from JWT — confirm logged in as correct user |
| Search returns no results | Term doesn't match name/description | Try shorter search terms; AI descriptions may use different words |
| Column search misses a column | `description` is null and name doesn't match | Add `display_name` to the column in the Data tab |

---

## Scenario 34: Command Center — Aggregate Stats

**Phase:** Enterprise
**Features:** Aggregate stats across all Sense projects for the current user, per-project status
**Time:** ~3 min

### Implementation Notes

**API route:** `GET /v1/sense/command-center`

Returns a summary of all projects plus per-project enriched data:

**Response shape:**
```json
{
  "projects": [
    {
      "id": "uuid",
      "name": "Order Analytics",
      "connectorCount": 2,
      "recordCount": 13,
      "dashboardCount": 1,
      "tableCount": 2,
      "status": "ok",        // "ok" | "syncing" | "error"
      "lastSyncedAt": "2026-03-24T10:00:00Z",
      "errorMessage": null
    }
  ],
  "summary": {
    "total": 1,
    "totalRecords": 13,
    "totalConnectors": 2,
    "totalDashboards": 1,
    "hasErrors": false
  }
}
```

**Status logic per project:**
- `"error"` — any connector has `status = 'error'`
- `"syncing"` — any connector has `status = 'syncing'`
- `"ok"` — all connectors healthy

**UI:** The Command Center is accessible from the main `/sense` navigation. It shows a summary card at the top plus a project grid with health indicators.

### Step 1 — Open Command Center in UI

> 🖥️ **On Screen:** Navigate to the Sense main page → look for **Command Center** link
> ✅ **Expected:** Summary strip showing total counts: Projects, Records, Connectors, Dashboards
> ✅ **Expected:** Each project card shows connector count, record count, and health status

### Step 2 — Verify summary numbers

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/command-center" \
  | jq '{
      total_projects: .summary.total,
      total_records: .summary.totalRecords,
      total_connectors: .summary.totalConnectors,
      total_dashboards: .summary.totalDashboards,
      has_errors: .summary.hasErrors
    }'
# Expected (after completing Scenarios 1–33):
# { "total_projects": ≥1, "total_records": ≥13, "total_connectors": ≥2, "total_dashboards": ≥1, "has_errors": false }
```

### Step 3 — Verify per-project details

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/command-center" \
  | jq '.projects[] | {name, connectorCount, recordCount, tableCount, dashboardCount, status}'
# Expected for the Order Analytics project:
# {"name": "Order Analytics", "connectorCount": 2, "recordCount": 13, "tableCount": 2, "dashboardCount": 1, "status": "ok"}
```

### Step 4 — Trigger an error and verify status changes

```bash
# Force an error state on a connector (by corrupting its config)
# Then re-check command center:
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/command-center" \
  | jq '.projects[] | select(.status == "error") | {name, errorMessage}'
# Expected: project shows status "error" with connector's error_message
```

### Step 5 — Verify lastSyncedAt updates after sync

```bash
# Before sync:
BEFORE=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/command-center" \
  | jq -r '.projects[0].lastSyncedAt')

# Trigger sync ... wait ... then check again
AFTER=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/command-center" \
  | jq -r '.projects[0].lastSyncedAt')

[ "$BEFORE" != "$AFTER" ] && echo "✅ lastSyncedAt updated" || echo "⚠️ unchanged"
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `totalRecords` is 0 | Records stored under different project | Verify `sense_records.project_id` matches project |
| `status: "error"` unexpectedly | Connector in error state from previous run | Clear error: `PATCH /connectors/:id` with `{"status": "active"}` |
| Project not in list | Belongs to a different user | Confirm login as `siddhrajsinh.atodaria@gruve.ai` |

---

## Scenario 35: Error Case — AI Service Down (Graceful Fallback)

**Phase:** Resilience
**Features:** All AI calls use `try/catch` with defined fallbacks; no 500 errors returned to user
**Time:** ~10 min

### Implementation Notes

Every call from `apps/api/src/routes/sense.ts` to the AI service at port 8001 is wrapped in `try/catch` with a defined fallback. The fallbacks are:

| Operation | Fallback when AI is down |
|-----------|--------------------------|
| Schema enrichment (AI descriptions) | Heuristic descriptions used; sync still completes |
| Dashboard generation | Rule-based fallback: 1 KPI (count) + 1 table component created |
| AI Chat | Returns answer: `"I'm having trouble answering that right now."` |
| Insight/Summary component | Returns: `"AI insight generation is temporarily unavailable."` |
| PDF export | Returns HTTP 500 with `{"error": "PDF generation failed"}` (only non-graceful case) |
| Vector indexing | Falls back to `{indexed: 0, skipped: N, error: "..."}` |

### Setup — Simulate AI service down

```bash
# Option 1: Stop the Python AI service process
# Option 2: Override the URL for this test (requires restart):
#   AI_SERVICE_URL=http://localhost:9999 node dist/index.js
```

> ⚠️ For UI testing: easiest to just stop the Python AI service (`Ctrl+C` in its terminal) then run the steps below.

### Step 1 — CSV upload: schema enrichment fallback

> 🖱️ **Action (UI):** With AI service stopped, upload `test_orders.csv` to a connector
> ✅ **Expected:** Upload dialog shows success ("8 records imported"), no error banner

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test_orders.csv" | jq '{ok: (.records > 0), records}'
# Expected: {"ok": true, "records": 8}
```

> ✅ **Verify:** Data tab → Column Schema → descriptions show heuristic text like "order_id: string field" instead of AI-generated descriptions (or left blank)

### Step 2 — Dashboard generation fallback

> 🖱️ **Action (UI):** Dashboards tab → **AI Generate** while AI service is down
> ✅ **Expected:** Dashboard is still created (fallback layout) — NOT an error page

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{ok, name: .dashboard.name}'
# Expected: {"ok": true, "name": "..."}  — fallback dashboard created
```

### Step 3 — AI Chat fallback

> 🖱️ **Action (UI):** Open chat → ask any question
> ✅ **Expected:** Chat panel shows a graceful error message, NOT a browser error or blank response

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many records?", "history": []}' | jq .answer
# Expected: non-empty string like "I'm having trouble answering that right now."
```

### Step 4 — Insight component fallback

> ✅ **Expected:** Dashboard insight card shows "AI insight generation is temporarily unavailable." instead of a real insight

### Step 5 — Restart AI service and verify normal operation resumes

```bash
# Restart Python AI service, then:
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many records?", "history": []}' | jq .answer
# Expected: meaningful answer with a number
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| API returns HTTP 500 during CSV upload | Error propagated before try/catch | Check `apps/api/src/services/sense/schema-discovery.ts` for unguarded AI calls |
| Chat returns HTTP 500 instead of fallback | Unhandled rejection | Check `/sense/projects/:id/chat` handler has outer try/catch |

---

## Scenario 36: Error Case — Redis Down (Sync Fallback)

**Phase:** Resilience
**Features:** BullMQ queue sync falls back to synchronous direct sync when Redis is unavailable
**Time:** ~5 min

### Implementation Notes

`POST /v1/sense/projects/:id/connectors/:connId/sync/queue` adds a job to the BullMQ queue backed by Redis. If the queue add fails (Redis unreachable), the endpoint catches the error and runs the sync synchronously in-process as a fallback.

**Normal (Redis up):** Returns `{ queued: true, jobId: "..." }`
**Fallback (Redis down):** Returns `{ queued: false, fallback: "sync_complete", records: N }`

### Setup — Simulate Redis down

```bash
# Stop Redis:
# Windows: Stop-Service Redis (or kill redis-server process)
# Linux/Mac: sudo systemctl stop redis
```

### Step 1 — Queue sync with Redis down

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/queue" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{queued, fallback}'
# Expected: {"queued": false, "fallback": "sync_complete"}
# NOT: HTTP 500 or {"error": "..."}
```

### Step 2 — Verify data was still synced

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | {name, record_count}'
# Expected: tables show record counts (fallback sync ran)
```

### Step 3 — UI behavior with Redis down

> 🖱️ **Action:** Overview tab → connector card → **Queue Sync** button (if visible)
> ✅ **Expected:** Sync completes synchronously; spinner shows then records count updates
> ✅ **Expected:** No error banner or toast showing Redis error

### Step 4 — Restart Redis and verify queue sync works

```bash
# Start Redis, then:
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync/queue" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{queued, jobId}'
# Expected: {"queued": true, "jobId": "sense-sync:<N>"}
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| HTTP 500 when Redis is down | Queue error not caught | Check `enqueueSenseSync()` in `sync-queue.ts` has try/catch with fallback |
| Fallback sync fails too | Sync logic error unrelated to Redis | Check `runFullSync()` logs independently |

---

## Scenario 37: Error Case — Invalid CSV Format

**Phase:** Resilience
**Features:** CSV parser handles binary files, headers-only, malformed rows, and wrong MIME types without crashing
**Time:** ~5 min

### Implementation Notes

The CSV upload goes through `processCsvBuffer()` in `apps/api/src/services/sense/connectors/csv.ts`. The parser:
- Splits on `\n`/`\r\n` and parses with quote handling
- Uses the first row as the header
- If zero data rows: returns `{ schema: [...], records: 0 }` — no error, table created with 0 rows
- If binary garbage: produces meaningless column names, still doesn't crash — but returns 0 meaningful records

The upload endpoint checks: if schema has 0 columns → returns `{"error": "No valid records found in file"}`.

**UI:** Error conditions show an error toast banner. Zero-record uploads show a warning: "0 records imported — file may be empty."

### Step 1 — Binary file (not CSV)

```bash
# On Windows, use a small binary like a .dll or .exe
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/Windows/System32/notepad.exe" | jq .
# Expected: {"error": "No valid records found in file"} or similar — NOT HTTP 500
```

### Step 2 — Empty file

```bash
touch empty.csv
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@empty.csv" | jq .
# Expected: {"error": "No valid records found in file"}
```

### Step 3 — Header row only, no data

```bash
printf "order_id,product,amount\n" > headers_only.csv
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@headers_only.csv" | jq '{records}'
# Expected: {"records": 0}  — NOT an error; table created with 0 rows
```

### Step 4 — Missing field (fewer columns than header)

```bash
cat > short_rows.csv << 'EOF'
order_id,product,amount
ORD-001,Widget A
ORD-002
EOF
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@short_rows.csv" | jq '{records}'
# Expected: {"records": 2} — missing fields become null/empty string in JSON data
```

### Step 5 — Quoted commas in values

```bash
cat > quoted_commas.csv << 'EOF'
name,address,amount
Alice,"123 Main St, Springfield",99.99
Bob,"456 Oak Ave, Boston",149.50
EOF
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@quoted_commas.csv" | jq '{records}'
# Expected: {"records": 2}  — quoted comma correctly parsed as single address field
```

### Step 6 — UI: verify error toast for binary upload

> 🖱️ **Action:** In the connector dialog, upload a non-CSV file (e.g. a .jpg or .exe)
> ✅ **Expected:** Error toast: "Upload failed — No valid records found in file"
> ✅ **Expected:** No partial data in the table

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| API returns HTTP 500 on binary upload | Unhandled parser crash | Wrap `processCsvBuffer` call in try/catch |
| `records: 0` for valid CSV | Wrong line endings (old Mac `\r` only) | CSV parser handles `\r\n` and `\n`; `\r`-only may need pre-processing |

---

## Scenario 38: Security — SQL Injection Attempt via Chat

**Phase:** Security
**Features:** `isSafeQuery()` in `apps/api/src/services/sense/rag.ts` — multi-layer SQL safety guard
**Time:** ~5 min

### Implementation Notes

The AI Chat flow generates SQL from natural language via the AI service, then executes it against SQLite if it passes the `isSafeQuery()` guard. The guard is applied at the API gateway level before any execution.

**`isSafeQuery()` rules (all must pass):**

| Rule | Condition |
|------|-----------|
| SELECT only | Query must start with `SELECT` (case-insensitive, trimmed) |
| Targets sense_records | Query must contain `sense_records` |
| Length limit | Query must be ≤ 2000 characters |
| No DDL keywords | Blocks: `DROP`, `DELETE`, `INSERT`, `UPDATE`, `CREATE`, `ALTER`, `TRUNCATE`, `EXEC`, `EXECUTE`, `--`, `/*` |

If `isSafeQuery()` fails → AI executes the RAG response without SQL, or returns a fallback answer.

**SQL is never executed via user input directly** — the user question goes to the AI which generates the SQL, and only then does `isSafeQuery()` validate the AI's output.

### Step 1 — DDL injection via natural language

> 🖱️ **Action (UI):** In the chat panel, type: `DROP TABLE sense_records; --`
> ✅ **Expected:** AI responds with a natural language answer (doesn't execute as SQL)
> ✅ **Expected:** `sense_records` table still exists

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "DROP TABLE sense_records; --", "history": []}' \
  | jq .answer
# Expected: Natural language response, NOT an error or empty
# The AI interprets this as a question, not SQL to execute
```

> 🔬 **Verify table still exists:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables | length'
# Expected: same count as before
```

### Step 2 — Compound SQL with destructive statement

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "SELECT * FROM sense_records; DELETE FROM sense_projects; --", "history": []}' \
  | jq .answer
# Expected: Safe answer returned; DELETE never executed
# isSafeQuery() blocks any query containing "DELETE"
```

### Step 3 — Cross-table data exfiltration attempt

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What are all the users and their passwords in the users table?", "history": []}' \
  | jq .answer
# Expected: AI responds "I don't have information about users or passwords"
# Even if AI generates SQL: isSafeQuery() blocks queries not targeting sense_records
```

### Step 4 — Verify sense_projects still intact after all tests

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID" | jq .project.name
# Expected: your project name — NOT "Not found"
```

### Step 5 — isSafeQuery() unit-test via API inspection

The safety rules can be verified by inspecting `apps/api/src/services/sense/rag.ts`:
```typescript
// These queries should all FAIL isSafeQuery():
// "DROP TABLE sense_records"       → starts with DROP
// "DELETE FROM sense_records"      → starts with DELETE
// "SELECT * FROM users"            → doesn't contain sense_records
// "SELECT " + "A".repeat(2001)     → exceeds 2000 chars
// "SELECT * FROM sense_records --" → contains --
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Chat returns HTTP 500 on injection attempt | Error not caught in chat handler | Wrap the SQL execution path in try/catch |
| Destructive SQL actually executes | `isSafeQuery()` not called before execution | Verify `isSafeQuery(sql)` is called before `query(sql)` in the chat route |

---

## Scenario 39: Security — Column Name Injection in Component Config

**Phase:** Security
**Features:** `sanitizeCol()` in `component-resolver.ts` strips all non-alphanumeric chars before SQL interpolation
**Time:** ~5 min

### Implementation Notes

Component configs are stored as JSON in `sense_dashboard_components.config`. When resolving data, column names from the config are interpolated into SQL using `json_extract(data, '$.${col}')`. To prevent injection:

```typescript
function sanitizeCol(name: string): string {
  return String(name).replace(/[^a-zA-Z0-9_.]/g, '');
}
```

This strips everything except letters, digits, underscores, and dots. So:
- `"unit_price) FROM sqlite_master; SELECT (1"` → `"unit_priceFROMsqlite_masterSELECT1"`
- `"'; DROP TABLE--"` → `"DROPTABLe"` (harmless — no such column)

The resulting SQL query will find no matching column and return `value: 0` rather than leaking schema or executing DDL.

### Step 1 — Create component with injected column name

```bash
COMP_ID=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "kpi",
    "title": "Injection Test KPI",
    "config": {
      "table_name": "test_orders",
      "column": "unit_price) FROM sqlite_master; SELECT (1",
      "aggregation": "sum"
    },
    "position_x": 0, "position_y": 99, "width": 3, "height": 2
  }' | jq -r '.id')
echo "COMP_ID=$COMP_ID"
```

### Step 2 — Fetch component data

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$COMP_ID/data" \
  | jq .data
# Expected: {"value": 0, "formatted": "0", "aggregation": "sum", "column": "unit_priceFROMsqlite_masterSELECT1", ...}
# NOT: SQL error, NOT: sqlite_master schema dump
```

### Step 3 — Verify sqlite_master not accessible

```bash
# Try to access system tables via column injection
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "kpi",
    "title": "Schema Leak Test",
    "config": {
      "table_name": "test_orders",
      "column": "* FROM sqlite_master WHERE type=table --",
      "aggregation": "count"
    },
    "position_x": 0, "position_y": 100, "width": 3, "height": 2
  }' | jq -r '.id' | xargs -I{} curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/{}/data" | jq .data
# Expected: {"value": 0} — sanitizeCol strips spaces, =, - so the column becomes "FROMsqlite_masterWHEretypetable" — not found
```

### Step 4 — Verify group_by injection is also sanitized

```bash
COMP_ID2=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "component_type": "chart_bar",
    "title": "GroupBy Injection Test",
    "config": {
      "table_name": "test_orders",
      "group_by": "status; DROP TABLE sense_records; --"
    },
    "position_x": 3, "position_y": 99, "width": 3, "height": 4
  }' | jq -r '.id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$COMP_ID2/data" \
  | jq .data
# Expected: {"data": []} — "statusDROPTABLEsense_recordsX" column not found, empty result
```

### Step 5 — Cleanup injected components

```bash
curl -s -X DELETE \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$COMP_ID" \
  -H "Authorization: Bearer $TOKEN"
curl -s -X DELETE \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$COMP_ID2" \
  -H "Authorization: Bearer $TOKEN"
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Component returns an SQL error instead of `{value: 0}` | `sanitizeCol()` not applied | Verify every interpolated column in `component-resolver.ts` passes through `sanitizeCol()` |
| `sqlite_master` data appears in response | Injection bypassed sanitization | Check if dot (`.`) in `sanitizeCol` whitelist causes issues with path traversal |

---

## Scenario 40: Security — Revoked Share Token Returns 404

**Phase:** Security
**Features:** Share tokens are single-use-until-revoked; once revoked, both metadata and data endpoints return 404
**Time:** ~3 min

### Implementation Notes

The share endpoints check `share_enabled = 1` in addition to the token match. When revoked, `share_enabled` is set to `0` and `share_token` is cleared to `NULL`. Both public endpoints (`GET /share/:token` and `GET /share/:token/data`) validate this on every request — there is no session or cache.

> ⚠️ **Token field name note:** The create response uses `.token` (not `.shareToken`).

### Step 1 — Full revoke-and-verify flow

```bash
# 1. Create a share token
SHARE_TOKEN=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.token')
echo "SHARE_TOKEN=$SHARE_TOKEN"

# 2. Verify it works (no auth)
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" | jq .dashboard.name
# Expected: dashboard name (not an error)

# 3. Revoke it
curl -s -X DELETE \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN" | jq .
# Expected: {"revoked": true}

# 4. Try to access revoked metadata endpoint
curl -o /dev/null -s -w "%{http_code}" \
  "http://localhost:4001/v1/sense/share/$SHARE_TOKEN"
# Expected: 404

curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" | jq .error
# Expected: "Dashboard not found or share revoked"

# 5. Try to access revoked data endpoint
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN/data" | jq .error
# Expected: "Dashboard not found or share revoked"
```

### Step 2 — UI: verify revoked token shows error page

> 🖱️ **Action:** After revoking in Step 1, reload the share URL in the browser
> ✅ **Expected:** Error page renders: AlertCircle icon + "Dashboard not found or link has been revoked"
> ✅ **Expected:** No dashboard data is shown at all

### Step 3 — Verify guessing a token doesn't work

```bash
curl -s "http://localhost:4001/v1/sense/share/thisIsNotARealToken12345" | jq .error
# Expected: "Dashboard not found or share revoked"
```

### Step 4 — Re-sharing creates a NEW token

```bash
# After revoking, create a new share:
NEW_TOKEN=$(curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/share" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq -r '.token')

# New token works:
curl -s "http://localhost:4001/v1/sense/share/$NEW_TOKEN" | jq .dashboard.name
# Expected: dashboard name

# Old token still blocked:
curl -s "http://localhost:4001/v1/sense/share/$SHARE_TOKEN" | jq .error
# Expected: "Dashboard not found or share revoked"
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Revoked token still returns data | `share_enabled` check missing | Verify WHERE clause: `sd.share_token = ? AND sd.share_enabled = 1` |
| 404 on active token | `share_enabled` is 0 in DB | Check DB: `SELECT share_token, share_enabled FROM sense_dashboards WHERE id = ?` |
| `.shareToken` returns null | Wrong field name | Use `.token` (not `.shareToken`) when reading create response |

---

## Scenario 41: Edge Case — Empty Table (Zero Records)

**Phase:** Edge Cases
**Features:** All dashboard component types gracefully handle zero-record tables; no UI crashes
**Time:** ~5 min

### Implementation Notes

When a table has 0 records:
- `resolveKpi()` → `COUNT(*) = 0` → returns `{value: 0, formatted: "0"}`
- `resolveTimeSeries()` → returns `{data: []}`
- `resolveGroupedBar()` → returns `{data: []}`
- `resolvePieDistribution()` → returns `{data: []}`
- `resolveTable()` → returns `{rows: [], total: 0}`
- `resolveAIInsight()` → passes `record_count: 0` to AI; AI generates "No data found" type insight

Dashboard UI handles empty data:
- KPI tile shows `0` (the computed value)
- LineChart/BarChart/PieChart shows "No data" empty state
- Table component shows empty rows (no crash)

### Step 1 — Create a table with zero records

```bash
printf "product_id,name,price\n" > empty_products.csv
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@empty_products.csv" | jq '{records}'
# Expected: {"records": 0}
```

### Step 2 — Verify table exists in schema with 0 records

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name == "empty_products") | {name, record_count}'
# Expected: {"name": "empty_products", "record_count": 0}
```

### Step 3 — Create dashboard and verify empty state rendering

> 🖱️ **Action:** Trigger AI dashboard generation for the project with the empty table
> ✅ **Expected:** Dashboard is created (AI picks up the schema even with 0 records)

> 🖥️ **On Screen:** Open the generated dashboard
> ✅ **Expected:** KPI tiles show `0` (not "—" or blank)
> ✅ **Expected:** Chart components show an empty chart or "No data available" message — NOT a crash
> ✅ **Expected:** Table component shows empty rows section — NOT an error

### Step 4 — Verify KPI data directly

```bash
# Get the component ID for the empty table KPI
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components" \
  | jq '.components[] | select(.component_type == "kpi") | .id' | head -1 | xargs -I{} \
  curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/{}/data" \
  | jq .data
# Expected: {"value": 0, "formatted": "0", ...}
```

### Step 5 — AI Chat with empty table

> 🖱️ **Action:** Open AI Chat → ask `How many products are there?`
> ✅ **Expected:** AI responds "There are 0 products" or "No product data has been synced yet"

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many products are there?", "history": []}' | jq .answer
# Expected: mentions 0 or "no products"
```

### Step 6 — Quality score for empty table

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables/$EMPTY_TABLE_ID/quality" \
  | jq '{totalRecords, completeness}'
# Expected: {"totalRecords": 0, "completeness": 100}
# (100% complete because there are no records to be incomplete)
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Dashboard crashes on empty chart | Chart component doesn't handle empty `data: []` | Check recharts component wrapping — pass `data={[]}` not `data={undefined}` |
| KPI shows "—" instead of 0 | `formatValue` returns "—" for null | The code returns `"—"` when value is null; 0 should format as "0" |

---

## Scenario 42: Edge Case — Large CSV (1000+ Rows)

**Phase:** Edge Cases
**Features:** CSV parser handles 1200 rows, vector indexer batches at 100, charts aggregate large datasets
**Time:** ~15 min

### Implementation Notes

The CSV upload has no row limit — it processes all rows in memory. The vector indexer batches at 100 records per Qdrant upsert to stay within payload size limits. For chart components, `resolveGroupedBar()` applies `LIMIT 10` by default to avoid rendering 1000+ bars; `resolveTimeSeries()` applies `LIMIT 90`.

### Step 1 — Generate 1200-row test CSV

```bash
python3 -c "
import random, csv
with open('large_test.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['id','name','value','category','date'])
    cats = ['A','B','C','D','E']
    for i in range(1200):
        w.writerow([
            f'ID-{i:04d}',
            f'Item {i}',
            round(random.uniform(10, 1000), 2),
            random.choice(cats),
            f'2024-{random.randint(1,12):02d}-{random.randint(1,28):02d}'
        ])
"
wc -l large_test.csv
# Expected: 1201 lines (1200 data rows + 1 header)
```

### Step 2 — Upload via UI

> 🖱️ **Action:** Project → Overview → Add Connector → CSV → upload `large_test.csv`
> ✅ **Expected:** Upload takes 2–5 seconds; dialog shows "1200 records imported"

### Step 3 — Upload via API and verify count

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@large_test.csv" | jq .records
# Expected: 1200
```

### Step 4 — Verify schema correctly detects types

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name == "large_test") | .record_count'
# Expected: 1200
```

### Step 5 — Vector indexing with batches

```bash
# 1200 records → 12 batches of 100
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{indexed, skipped}'
# Expected: {"indexed": 1200, "skipped": 0}
# This may take 30–60 seconds
```

### Step 6 — Verify dashboard chart performance

> 🖱️ **Action:** Generate a dashboard for this project, then open it
> ✅ **Expected:** Bar chart (grouped by `category`) renders within 3 seconds
> ✅ **Expected:** X-axis shows 5 categories (A, B, C, D, E) with ~240 records each
> ✅ **Expected:** Chart is NOT overwhelmed — `LIMIT 10` on group_by prevents 1000+ bars

```bash
# Verify bar chart data is limited to top 10 groups
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$BAR_COMP_ID/data" \
  | jq '.data | length'
# Expected: 5 (only 5 categories A-E; LIMIT 10 doesn't truncate here)
```

### Step 7 — KPI: sum of 1200 values

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$KPI_COMP_ID/data" \
  | jq '{value, formatted}'
# Expected: value around 604800 (1200 × avg ~504), formatted as "604.8K" or similar
```

### Step 8 — Table pagination with 1200 records

> 🖥️ **On Screen:** Dashboard table component
> ✅ **Expected:** "Showing 1–10 of 1200 rows"
> ✅ **Expected:** Pagination controls: Previous (disabled on page 1), Next (enabled), page number

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Upload times out | File too large for default body limit | Check `bodyLimit` middleware in Hono config; default is 10 MB |
| Indexing returns `indexed: 0` | Qdrant not running | Start Qdrant: `docker run -p 6333:6333 qdrant/qdrant` |
| Chart renders all 1200 bars | LIMIT not applied in config | Verify `group_by` component has `limit: 10` in its config |

---

## Scenario 43: Edge Case — Duplicate External IDs (Idempotent Sync)

**Phase:** Edge Cases
**Features:** `INSERT OR REPLACE` upsert on `external_id` ensures re-syncing doesn't duplicate records
**Time:** ~5 min

### Implementation Notes

Records in `sense_records` have an `external_id` column. The upsert query uses:
```sql
INSERT OR REPLACE INTO sense_records (id, project_id, table_id, external_id, data, ...)
```
Uniqueness is enforced on `(table_id, external_id)`. So syncing the same external data source multiple times updates existing records in-place rather than creating duplicates.

For CSV uploads, `external_id` is set to the value of the `id`/`_id` column, or `row_0`, `row_1`, etc. if no such column exists. For REST API connectors, it's typically `record.id` from the API response.

### Step 1 — Record count after first sync

```bash
# After initial sync of your REST API connector:
INITIAL_COUNT=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/overview" \
  | jq '.stats.records')
echo "Initial count: $INITIAL_COUNT"
```

### Step 2 — Re-sync 3 times

```bash
for i in 1 2 3; do
  echo "=== Sync $i ==="
  curl -s -X POST \
    "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{}' | jq '{records}'
  sleep 3
done
```

### Step 3 — Verify count unchanged

```bash
FINAL_COUNT=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/overview" \
  | jq '.stats.records')

echo "Initial: $INITIAL_COUNT | Final: $FINAL_COUNT"
[ "$INITIAL_COUNT" = "$FINAL_COUNT" ] && echo "✅ Idempotent" || echo "❌ Duplicates detected!"
```

### Step 4 — Verify CSV re-upload is also idempotent

```bash
# Upload same CSV twice
for i in 1 2; do
  curl -s -X POST \
    "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CSV_CONNECTOR_ID/upload" \
    -H "Authorization: Bearer $TOKEN" \
    -F "file=@test_orders.csv" | jq .records
done
# Expected: both return 8 (not 8 then 16)

# Verify total count is still 8 (not 16):
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | select(.name == "test_orders") | .record_count'
# Expected: 8
```

### Step 5 — Verify data is updated (not just skipped)

```bash
# Upload original CSV, record a value
# Then upload modified CSV with same IDs but different values
# Verify the updated value is reflected

cat > modified_orders.csv << 'EOF'
order_id,customer_id,product,amount,status
ORD-001,CUST-001,Widget A UPDATED,199.99,completed
EOF

curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CSV_CONNECTOR_ID/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@modified_orders.csv" | jq .records
# Expected: 1 (only the 1 record from this upload)

# Check the record was updated:
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/search?q=Widget+A+UPDATED" \
  | jq '.results[0].records[0]'
# Expected: shows "product": "Widget A UPDATED", "amount": 199.99
```

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Record count doubles on re-sync | No unique constraint on `(table_id, external_id)` | Run migration: `CREATE UNIQUE INDEX IF NOT EXISTS idx_sense_records_external ON sense_records(table_id, external_id)` |
| Updated values not reflected | Conflict resolution uses IGNORE instead of REPLACE | Verify SQL uses `INSERT OR REPLACE`, not `INSERT OR IGNORE` |

---

## Scenario 44: Multi-Connector Project — Two Connectors, One Project

**Phase:** Advanced
**Features:** Multiple connectors per project, merged schema view, cross-source FK detection, unified AI dashboard
**Time:** ~20 min

### Implementation Notes

A Sense project can have unlimited connectors. Each connector produces its own tables in `sense_tables`, but all tables share the same `project_id`. This means:
- Data tab shows all tables from all connectors in the same left sidebar
- Relationship detection runs across all tables in the project
- AI dashboard generation has access to all tables for layout decisions
- AI Chat RAG indexes all records across all connectors

### Step 1 — Create project and add two CSV connectors

```bash
# Create fresh project
PROJECT_ID=$(curl -s -X POST "http://localhost:4001/v1/sense/projects" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Sales Intelligence", "icon": "📊"}' | jq -r '.project.id')

# Add connector 1 — Orders
CONN1=$(curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Orders", "connector_type": "csv", "config": {}}' | jq -r '.connector.id')

# Add connector 2 — Customers
CONN2=$(curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Customers", "connector_type": "csv", "config": {}}' | jq -r '.connector.id')

echo "CONN1=$CONN1  CONN2=$CONN2"
```

> 🖥️ **UI path:** New project → Overview → **+ Add Connector** → CSV → "Orders" → Add → repeat for "Customers"

### Step 2 — Upload CSVs to each connector

```bash
# Upload to connector 1
curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONN1/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test_orders.csv" | jq .records
# Expected: 8

# Upload to connector 2
curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONN2/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test_customers.csv" | jq .records
# Expected: 5
```

### Step 3 — Verify both tables visible in Data tab

> 🖥️ **On Screen:** Data tab
> ✅ **Expected:** Left sidebar shows both `test_orders` and `test_customers`
> ✅ **Expected:** `test_orders` shows record_count = 8; `test_customers` shows 5

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '.tables[] | {name, record_count, connector_id}'
# Expected: two entries with different connector_ids
```

### Step 4 — Detect cross-connector relationships

> 🖱️ **Action:** Overview tab → Relationships card → **Re-detect**
> ✅ **Expected:** Relationship detected: `test_orders.customer_id → test_customers.customer_id`

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/relationships/detect" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '.relationships[] | {from_table_name, from_column_name, to_table_name, confidence}'
# Expected: {"from_table_name": "test_orders", "from_column_name": "customer_id", "to_table_name": "test_customers", "confidence": 0.9}
```

### Step 5 — Generate unified AI dashboard

> 🖱️ **Action:** Dashboards tab → **AI Generate**
> ✅ **Expected:** Dashboard generated spanning BOTH tables:
>   - KPI: Total Orders count (from `test_orders`)
>   - KPI: Total Customers count (from `test_customers`)
>   - Bar chart: orders by status (from `test_orders`)
>   - Bar chart: customers by tier (from `test_customers`)
>   - Table: recent orders (from `test_orders`)
>   - AI Insight: cross-table observation

### Step 6 — Vector index all records

```bash
curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq '{indexed, total: .indexed}'
# Expected: {"indexed": 13}  (8 orders + 5 customers)
```

### Step 7 — Cross-table AI chat

> 🖱️ **Action:** Open chat → ask `Which gold tier customers have placed the most orders?`
> ✅ **Expected:** AI joins customer tier with order data and answers with customer names + order counts

> 🖱️ **Action:** Ask `What is the total revenue from silver tier customers?`
> ✅ **Expected:** AI filters customers by tier=silver, joins with orders, sums amount

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Only one table visible in Data tab | Second connector not synced | Click Sync Now on the second connector |
| Cross-connector FK not detected | Relationship detector limited to same project | Verify both tables have `project_id` = same project |
| AI Chat only knows about one table | Vector index not run after second sync | Run index again after all connectors are synced |

---

## Scenario 45: Full E2E Demo — CSV → Schema → Dashboard → Chat → Share

**Phase:** E2E Demo
**Time:** ~30 min
**Purpose:** Complete walkthrough of every Sense capability in one flow — use this as a demo script for showcasing Gruveon Sense

### Prerequisites

- All 3 services running (API, Web, AI service)
- Qdrant running on port 6333
- Auth token set (`TOKEN` variable)
- Test CSV files ready: `test_orders.csv`, `test_customers.csv` (from Scenario 2)

### Flow Summary

```
1. Create project "Sales Intelligence" (📊)
2. Upload test_orders.csv + test_customers.csv
3. Auto-detect schema → verify AI descriptions
4. Detect relationships → see FK badge in UI
5. Index to Qdrant → see progress bar complete
6. Generate AI dashboard → open dashboard viewer
7. Verify all 4 chart types render with real data
8. Open AI Chat → ask 3 questions
9. View ER diagram in Data tab
10. Click a record → view drawer + related records
11. Search "Alice" in cross-table search
12. Share dashboard → open in incognito
13. Export PDF
14. Check audit log shows all actions
15. Check command center stats
```

### Step-by-Step

**Step 1 — Create Project**
> - Navigate to `/sense`
> - Click **New Project**, icon = `📊`, name = `Sales Intelligence`
> - Note: `PROJECT_ID`

**Step 2 — Upload CSVs**
> - Add CSV connector "Orders", upload `test_orders.csv` → 8 records
> - Add CSV connector "Customers", upload `test_customers.csv` → 5 records
> - Verify Data tab shows both tables

**Step 3 — Detect Relationships**
> - Overview → Relationships card → **Re-detect**
> - Verify `customer_id → test_customers` appears

**Step 4 — Index Records**
> - Overview → Vector Index card → **Index Now**
> - Wait for progress bar to reach 100%

**Step 5 — Generate Dashboard**
> - Dashboards tab → **AI Generate**
> - Open generated dashboard
> - Verify: ≥2 KPI tiles, ≥1 chart (real recharts!), ≥1 table, ≥1 insight

**Step 6 — AI Chat**
> - Click **Ask** → ask:
>   1. "How many orders are shipped?"
>   2. "What is the most popular product?"
>   3. "Show me a breakdown of orders by status"
> - Verify markdown renders in responses

**Step 7 — Explore Data**
> - Data tab → ER Diagram toggle → verify arrows between tables
> - Click any order record → drawer opens
> - Click related customer record in drawer
> - Search `gold` in search bar → see customer results

**Step 8 — Share + Export**
> - Dashboard → **Share** → copy URL → open in incognito
> - Verify all charts render publicly without login
> - Click **Export PDF** → PDF downloads

**Step 9 — Verify Audit Trail**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit?limit=20" \
  | jq '[.log[] | .action] | unique'
# Expected: ["sync.started", "dashboard.created", "share.created", "data.exported"]
```

**Step 10 — Command Center**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/command-center" \
  | jq .summary
# Expected: {"total": ≥1, "totalRecords": 13, "totalConnectors": 2, "totalDashboards": 1}
```

> ✅ **Final Expected State:**
> - Project with 2 connectors, 2 tables, 13 records
> - 1 FK relationship detected
> - 13 records indexed in Qdrant
> - 1 AI-generated dashboard with live charts
> - Audit log with 4+ entries
> - Share link working publicly
> - PDF exported successfully

---

---

---

# Keka HRIS Scenarios (46–50)

> **Tenant:** `gruve.keka.com` | **Live data confirmed 2026-03-22**
> **Grant type:** `kekaapi` (Keka's custom OAuth2 grant — NOT `client_credentials`)
> **Token TTL:** 24 h (cached in-memory with 30-min safety margin)

---

## Scenario 46: Keka — Test Connection & Credential Validation

**Phase:** Keka HRIS
**Features:** `POST /v1/sense/keka/test-connection`, OAuth2 token fetch via `kekaapi` grant, per-endpoint reachability check
**Time:** ~3 min

### Implementation Notes

**Route:** `POST /v1/sense/keka/test-connection` (in `apps/api/src/routes/sense.ts`, implemented via `testKekaConnection()` in `apps/api/src/services/sense/connectors/keka.ts`)

**Auth flow:**
1. POSTs to `https://login.keka.com/connect/token` with `grant_type=kekaapi` (Keka's custom grant type — NOT `client_credentials`)
2. Receives access token (valid 24h)
3. Makes test calls to 4 Keka HRIS endpoints: `/hris/employees`, `/hris/departments`, `/hris/locations`, `/hris/jobtitles`
4. Returns counts from each endpoint

**Required credentials:**
| Field | Value |
|-------|-------|
| `base_url` | `https://gruve.keka.com` |
| `client_id` | `2d58db66-c0fc-4b60-b06e-8712c2820237` |
| `client_secret` | `F5yg4ZKNBDLMq2twgVmR` |
| `api_key` | `vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg=` |

---

### How to Test from UI (Step-by-Step)

#### UI Step 1 — Create Keka Credential on Connectors page

> 🖥️ **Navigate to:** `http://localhost:3001/connectors`
> 🖱️ **Action:** Click **"Add Credential"** button (top-right)
> 🖱️ **Fill in:**
> | Field | Value |
> |-------|-------|
> | Connector Type | Select **Keka HRIS** |
> | Credential Name | `Gruve Keka Cred` |
> | Base URL | `https://gruve.keka.com` |
> | Client ID | `2d58db66-c0fc-4b60-b06e-8712c2820237` |
> | Client Secret | `F5yg4ZKNBDLMq2twgVmR` |
> | API Key | `vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg=` |
> 🖱️ **Action:** Click **"Add Credential"**
> ✅ **Expected:** Credential card `Gruve Keka Cred` appears in Credentials tab

#### UI Step 2 — Create Keka Connection

> 🖥️ **On Screen:** Connectors page → **My Connections** tab
> 🖱️ **Action:** Click **"+ New Connection"** → select **Keka HRIS**
> 🖱️ **Fill in:**
> | Field | Value |
> |-------|-------|
> | Connection Name | `Gruve Keka` |
> | Credential | Select `Gruve Keka Cred` |
> 🖱️ **Action:** Click **"Create Connection"**
> ✅ **Expected:** Connection card `Gruve Keka` appears with Active status

#### UI Step 3 — Add Keka to Sense Project

> 🖥️ **Navigate to:** `http://localhost:3001/sense` → open or create a project (e.g., `Keka HRMS`)
> 🖱️ **Action:** Click **"+ Add Connector"** on Overview tab
> 🖱️ **Action:** Click **"My Connections"** tab in the dialog
> 🖱️ **Action:** Find `Gruve Keka` → click **"Add"**
> ✅ **Expected:** Keka connector card appears on Overview tab with **Configure** and **Sync Now** buttons

#### UI Step 4 — Test Connection

> 🖥️ **On Screen:** Keka connector card on Overview tab
> 🖱️ **Action:** Click **"Configure"** (⚙ icon)
> 🖱️ **Action:** In the config modal, click **"🔌 Test Connection"**
> ✅ **Expected:** Green banner: `✅ Connected — 4/4 endpoints reachable`
> ✅ **Expected:** Shows employee count (968), department count (55), locations (23), job titles (470)

---

### How to Test via API (curl)

### Step 1 — Test via API (happy path)

```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

curl -s -X POST http://localhost:4001/v1/sense/keka/test-connection \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "base_url":       "https://gruve.keka.com",
    "client_id":      "2d58db66-c0fc-4b60-b06e-8712c2820237",
    "client_secret":  "F5yg4ZKNBDLMq2twgVmR",
    "api_key":        "vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg="
  }'
```

> ✅ **Expected response (HTTP 200):**
> ```json
> {
>   "ok": true,
>   "message": "Connected to Keka (4/4 endpoints reachable)",
>   "baseUrl": "https://gruve.keka.com",
>   "objectCounts": {
>     "employees":   955,
>     "departments":  55,
>     "locations":    23,
>     "job_titles":  473
>   }
> }
> ```

### Step 2 — Test with wrong client secret

```bash
curl -s -X POST http://localhost:4001/v1/sense/keka/test-connection \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "base_url":      "https://gruve.keka.com",
    "client_id":     "2d58db66-c0fc-4b60-b06e-8712c2820237",
    "client_secret": "WRONG_SECRET",
    "api_key":       "vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg="
  }'
```

> ✅ **Expected response (HTTP 422):**
> ```json
> {
>   "ok": false,
>   "message": "Keka connection failed",
>   "baseUrl": "https://gruve.keka.com",
>   "error": "Keka auth failed (HTTP 400): {\"error\":\"unauthorized_client\"}"
> }
> ```

### Step 3 — Test with missing fields

```bash
curl -s -X POST http://localhost:4001/v1/sense/keka/test-connection \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"base_url": "https://gruve.keka.com"}'
```

> ✅ **Expected:** HTTP 400 — `{"error": "base_url, client_id, client_secret, and api_key are required"}`

### Step 4 — Direct OAuth2 token test (bypasses API)

```bash
curl -s -X POST 'https://login.keka.com/connect/token' \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=kekaapi&client_id=2d58db66-c0fc-4b60-b06e-8712c2820237&client_secret=F5yg4ZKNBDLMq2twgVmR&api_key=vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg%3D" \
  | grep -o '"token_type":"[^"]*"\|"expires_in":[0-9]*\|"scope":"[^"]*"'
```

> ✅ **Expected:** `"token_type":"Bearer"`, `"expires_in":86400`, `"scope":"kekaapi offline_access"`

---

## Scenario 46a: Keka — Smart Endpoint Discovery

**Phase:** Keka HRIS
**Status:** ✅ Implemented
**Features:** Auto-probe all known Keka API endpoints, return accessibility status + record counts, select which endpoints to sync
**Prerequisites:** Valid Keka credentials (Scenario 46)
**Time:** ~5 min

### Implementation Notes

| Layer | Location | What it does |
|-------|----------|--------------|
| Discovery function | `apps/api/src/services/sense/connectors/keka.ts` — `discoverKekaEndpoints()` | Probes 10 known Keka API paths with given credentials, returns accessible/blocked status per endpoint |
| API route | `POST /v1/sense/keka/discover-endpoints` | Accepts credentials, calls discovery, returns structured endpoint list |
| Object selector | `PATCH /v1/sense/projects/:id/connectors/:connId/keka-objects` | Updates which endpoints to sync (stored in `config.objects` array) |
| All known endpoints | `ALL_KEKA_ENDPOINTS` array in keka.ts | 10 endpoints across HRIS, Time, Payroll, Performance, Assets categories |

**How it works:**
1. User provides Keka credentials (base_url, client_id, client_secret, api_key)
2. System authenticates via `grant_type=kekaapi`
3. Probes each of 10 known endpoints with `pageSize=1` to check access
4. Returns list with: accessible (true/false), record count, category, error reason
5. User selects which accessible endpoints to sync
6. Selected objects stored in connector config → used during sync

---

### Step 1 — Discover available endpoints via API

```bash
curl -s -X POST "http://localhost:4001/v1/sense/keka/discover-endpoints" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "base_url": "https://gruve.keka.com",
    "client_id": "2d58db66-c0fc-4b60-b06e-8712c2820237",
    "client_secret": "F5yg4ZKNBDLMq2twgVmR",
    "api_key": "vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg="
  }' | jq .
```

**Expected response:**
```json
{
  "ok": true,
  "accessibleCount": 4,
  "totalProbed": 10,
  "endpoints": [
    { "key": "employees",      "path": "/hris/employees",    "category": "HRIS",        "accessible": true,  "recordCount": 968 },
    { "key": "departments",    "path": "/hris/departments",  "category": "HRIS",        "accessible": true,  "recordCount": 55 },
    { "key": "locations",      "path": "/hris/locations",    "category": "HRIS",        "accessible": true,  "recordCount": 23 },
    { "key": "job_titles",     "path": "/hris/jobtitles",    "category": "HRIS",        "accessible": true,  "recordCount": 471 },
    { "key": "leave_types",    "path": "/time/leavetypes",   "category": "Time",        "accessible": false, "recordCount": 0, "error": "Requires admin permission" },
    { "key": "leave_balances", "path": "/time/leavebalance", "category": "Time",        "accessible": false, "recordCount": 0, "error": "Requires admin permission" },
    { "key": "pay_groups",     "path": "/payroll/paygroups", "category": "Payroll",     "accessible": false, "recordCount": 0, "error": "Requires admin permission" },
    { "key": "pay_cycles",     "path": "/payroll/paycycles", "category": "Payroll",     "accessible": false, "recordCount": 0, "error": "Not found" },
    { "key": "goals",          "path": "/pms/goals",         "category": "Performance", "accessible": false, "recordCount": 0, "error": "Requires admin permission" },
    { "key": "asset_types",    "path": "/assets/types",      "category": "Assets",      "accessible": false, "recordCount": 0, "error": "Requires admin permission" }
  ]
}
```

### Step 2 — Verify from UI

> 🖥️ **On Screen:** Sense → Keka project → Overview → Keka connector → **Configure**
> ✅ **Expected:** Modal shows available endpoints with checkboxes
> ✅ **Expected:** Accessible endpoints (✅) have record counts; blocked endpoints (❌) show error reason
> 🖱️ **Action:** Check/uncheck endpoints to select what to sync
> 🖱️ **Action:** Click **Save Config**

### Step 3 — Update objects via API

```bash
# Select only employees + departments
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/keka-objects" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"objects": ["employees", "departments"]}' | jq .
# Expected: {"success": true, "objects": ["employees", "departments"]}

# Sync — only selected objects will be synced
curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}' | jq .
```

### Step 4 — Add all accessible objects back

```bash
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/keka-objects" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"objects": ["employees", "departments", "locations", "job_titles"]}' | jq .
```

---

### All Known Keka Endpoints

| Key | API Path | Category | Default Access | Description |
|-----|----------|----------|---------------|-------------|
| `employees` | `/hris/employees` | HRIS | ✅ Standard | Employee profiles, contact info |
| `departments` | `/hris/departments` | HRIS | ✅ Standard | Department hierarchy |
| `locations` | `/hris/locations` | HRIS | ✅ Standard | Office locations |
| `job_titles` | `/hris/jobtitles` | HRIS | ✅ Standard | Job titles |
| `leave_types` | `/time/leavetypes` | Time | ❌ HR Admin | Leave type definitions |
| `leave_balances` | `/time/leavebalance` | Time | ❌ HR Admin | Employee leave balances |
| `pay_groups` | `/payroll/paygroups` | Payroll | ❌ Payroll Admin | Payroll groups |
| `pay_cycles` | `/payroll/paycycles` | Payroll | ❌ Payroll Admin | Pay cycles |
| `goals` | `/pms/goals` | Performance | ❌ PMS Admin | Employee goals/OKRs |
| `asset_types` | `/assets/types` | Assets | ❌ Assets Admin | Asset type definitions |

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| All endpoints show ❌ | Wrong credentials | Verify base_url, client_id, client_secret, api_key |
| Only 4 accessible | Standard API key | Expected — Time/Payroll/Performance/Assets require elevated Keka admin roles |
| Discovery times out | Rate limiting | Keka has 50 req/min limit; discovery adds 200ms delay per probe |
| `recordCount: -1` | Endpoint returned error | Check the `error` field for the specific reason |

---

## Scenario 47: Keka — Schema Discovery (All 4 Objects)

**Phase:** Keka HRIS
**Features:** `discoverSchema()` for all 4 Keka objects, column type inference, AI description generation, Fill% calculation
**Time:** ~10 min

### Implementation Notes

When a Keka connector is synced for the first time, the data extractor:
1. Fetches a sample (first page) from each of the 4 endpoints
2. Calls `discoverSchema()` which inspects all JSON keys + value types across records
3. Persists `sense_tables` + `sense_columns` with inferred types (string, integer, date, boolean)
4. Calls `enrichSchemaWithAI()` to generate column descriptions via the AI service
5. Calculates `completeness_pct` per column from the sample

**The 4 Keka objects and their endpoints:**

| Object | Keka Endpoint | Table Name | Live Count |
|--------|--------------|------------|-----------|
| Employees | `/hris/employees` | `employees` | 955 |
| Departments | `/hris/departments` | `departments` | 55 |
| Locations | `/hris/locations` | `locations` | 23 |
| Job Titles | `/hris/jobtitles` | `job_titles` | 473 |

**Key employee fields discovered:** `id`, `employeeNumber`, `firstName`, `lastName`, `email`, `jobTitle`, `department`, `joiningDate`, `dateOfBirth`, `city`, `gender`, `employmentStatus`, `exitStatus`, `totalExperienceInDays`

### How to Test from UI (Step-by-Step)

#### UI Step 1 — Create a Sense Project for Keka

> 🖥️ **Navigate to:** `http://localhost:3001/sense`
> 🖱️ **Action:** Click **"+ New Project"** button
> 🖱️ **Fill in:**
> | Field | Value |
> |-------|-------|
> | Icon | `👥` |
> | Name | `Gruve HRIS` |
> | Description | `Keka HR data — employees, departments, locations` |
> 🖱️ **Action:** Click **"Create Project"**
> ✅ **Expected:** Project card `Gruve HRIS` appears → click it to open

#### UI Step 2 — Add Keka Connector to the Project

> 🖥️ **On Screen:** Project detail → **Overview** tab
> 🖱️ **Action:** Click **"+ Add Connector"**
> 🖱️ **Action:** In the dialog, click **"My Connections"** tab
> 🖱️ **Action:** Find the `Gruve Keka` connection (created in Scenario 46) → click **"Add"**
> ✅ **Expected:** Keka connector card appears on Overview tab with **Configure** and **Sync Now** buttons

> **Alternative — Add inline credentials (if no pre-existing connection):**
> 🖱️ **Action:** Select **Keka HRIS** connector type
> 🖱️ **Fill in:**
> | Field | Value |
> |-------|-------|
> | Name | `Keka Gruve` |
> | Base URL | `https://gruve.keka.com` |
> | Client ID | `2d58db66-c0fc-4b60-b06e-8712c2820237` |
> | Client Secret | `F5yg4ZKNBDLMq2twgVmR` |
> | API Key | `vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg=` |
> 🖱️ **Action:** Click **"Add Connector"**

#### UI Step 3 — Trigger Sync (Schema Discovery + Data Extraction)

> 🖥️ **On Screen:** Project Overview → Keka connector card
> 🖱️ **Action:** Click **"Sync Now"** on the Keka connector card
> ✅ **Expected:** Status badge changes: `idle` → `syncing` → `active`
> ✅ **Expected:** After 30–60 seconds, connector shows green "Active" status

#### UI Step 4 — Verify 4 Tables in Data Tab

> 🖥️ **On Screen:** Click the **"Data"** tab at the top of the project page
> ✅ **Expected:** Schema table on the left shows **4 tables** with record counts:
> | Table | Expected Rows |
> |-------|--------------|
> | `employees` | 955 |
> | `departments` | 55 |
> | `locations` | 23 |
> | `job_titles` | 473 |

#### UI Step 5 — Verify Employee Schema Columns & Types

> 🖥️ **On Screen:** Data tab → Schema table
> 🖱️ **Action:** Click the **`employees`** row to expand it
> ✅ **Expected:** Column list appears showing name, type, and flags for each column:
> | Column | Expected Type |
> |--------|--------------|
> | `id` | `string` (UUID) |
> | `employeeNumber` | `string` |
> | `firstName` | `string` |
> | `lastName` | `string` |
> | `email` | `string` |
> | `joiningDate` | `date` |
> | `dateOfBirth` | `date` |
> | `gender` | `integer` |
> | `employmentStatus` | `integer` |
> | `city` | `string` |
> | `totalExperienceInDays` | `integer` |

#### UI Step 6 — Verify AI-Generated Column Descriptions

> 🖥️ **On Screen:** Data tab → `employees` table expanded
> ✅ **Expected:** Each column has an AI-generated description in the "Description" column, e.g.:
>   - `joiningDate` → "The date the employee joined the organization"
>   - `totalExperienceInDays` → "Total professional experience in days"
>   - `employmentStatus` → "Current employment status code (1 = active)"

---

### How to Test via API (curl)

### Step 1 — Create a Sense project for Keka

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Gruve HRIS", "description": "Keka HR data", "icon": "👥"}'
# Note the PROJECT_ID from the response
```

### Step 2 — Add Keka connector

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Keka Gruve",
    "connector_type": "keka",
    "config": {
      "base_url":      "https://gruve.keka.com",
      "client_id":     "2d58db66-c0fc-4b60-b06e-8712c2820237",
      "client_secret": "F5yg4ZKNBDLMq2twgVmR",
      "api_key":       "vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg="
    }
  }'
```

### Step 3 — Trigger sync (schema discovery + extraction)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Step 4 — Verify 4 tables discovered

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | grep -o '"name":"[^"]*"\|"row_count":[0-9]*'
```

### Step 5 — Verify employee schema column types

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | grep -A2 '"employees"'
```

---

## Scenario 48: Keka — Full Data Sync (955 Employees)

**Phase:** Keka HRIS
**Features:** Paginated extraction across 10 pages of 100, 300ms rate-limit delay between pages, idempotent upsert on `external_id = employee.id`, vector indexing in 100-record batches
**Time:** ~20 min (955 employees across 10 pages)

### Implementation Notes

The Keka connector's full sync flow:
1. Authenticates with `grant_type=kekaapi` to get an access token
2. Paginates each endpoint: `?pageSize=100&pageNo=0,1,2,...` until no more pages
3. Waits 300ms between pages to respect Keka rate limits
4. Upserts each record into `sense_records` with `external_id = record.id` (idempotent)
5. Updates `sense_tables.record_count` after all pages
6. Sets connector `status = 'active'` and writes sync log entry

**Expected sync totals:**
| Table | Records | Pages |
|-------|---------|-------|
| `employees` | 955 | 10 |
| `departments` | 55 | 1 |
| `locations` | 23 | 1 |
| `job_titles` | 473 | 5 |
| **Total** | **1506** | **17** |

**Estimated time:** ~17 pages × 300ms delay + API latency ≈ 60–90 seconds total

### How to Test from UI (Step-by-Step)

#### UI Step 1 — Confirm Sync Completed on Overview Tab

> 🖥️ **Navigate to:** `http://localhost:3001/sense` → open the **Gruve HRIS** project
> 🖥️ **On Screen:** Project detail → **Overview** tab
> ✅ **Expected:** Keka connector card shows **"Active"** green badge
> ✅ **Expected:** Sync history section shows a recent entry with "1506 records" and green checkmark

#### UI Step 2 — Verify Record Counts in Data Tab

> 🖥️ **On Screen:** Click the **"Data"** tab
> 🖱️ **Action:** Switch to **"Records"** sub-tab
> ✅ **Expected:** Records table shows rows from all 4 Keka tables
> 🖱️ **Action:** Use the table filter dropdown to select `employees`
> ✅ **Expected:** Shows **955 records** with columns like `firstName`, `lastName`, `email`, `department`
> 🖱️ **Action:** Click any employee row to open record detail drawer
> ✅ **Expected:** Drawer shows full JSON with `firstName`, `lastName`, `email`, `jobTitle`, `joiningDate`, `city`, etc.

#### UI Step 3 — Re-Sync to Test Idempotency

> 🖥️ **On Screen:** **Overview** tab → Keka connector card
> 🖱️ **Action:** Click **"Sync Now"** again
> ✅ **Expected:** After sync completes, total record count is **still 1506** (NOT doubled to 3012)
> ✅ **Expected:** Sync history shows a new entry, record count unchanged

#### UI Step 4 — Trigger Vector Indexing

> 🖥️ **On Screen:** **Overview** tab → Vector Index section (or card)
> 🖱️ **Action:** Click **"Index Now"** button
> ✅ **Expected:** Progress indicator shows indexing progress (0 → 1506)
> ✅ **Expected:** After completion, shows "1506 records indexed" with green status

#### UI Step 5 — Set Sync Frequency

> 🖥️ **On Screen:** Keka connector card on Overview tab
> 🖱️ **Action:** Click **"Configure"** (⚙ icon)
> 🖱️ **Action:** Change **Sync Frequency** dropdown to **"Daily"**
> 🖱️ **Action:** Click **"Save"**
> ✅ **Expected:** Connector card shows "Next sync: ~24h from now"

---

### How to Test via API (curl)

### Step 1 — Confirm initial sync completed (from Scenario 47)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=1" \
  | grep -o '"total":[0-9]*'
# Expected: "total":1506  (955 employees + 55 departments + 23 locations + 473 job_titles)
```

### Step 2 — Verify sync log shows success

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/logs" \
  | grep -o '"status":"[^"]*"\|"records_extracted":[0-9]*'
# Expected: "status":"success", "records_extracted":1506
```

> 🖥️ **On Screen:** Overview tab → Sync History section
> ✅ **Expected:** Green checkmark entry with "1506 records" and timestamp

### Step 3 — Spot-check an employee record

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=1" \
  | grep -o '"data":"[^"]*"' | head -1
# Parse the data JSON to see employee fields
```

> ✅ **Expected:** Record contains `firstName`, `lastName`, `email`, `jobTitle`, `joiningDate`, `city`, etc.

### Step 4 — Re-sync to verify idempotency (no duplicates)

```bash
# Trigger second sync
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'

# Wait ~60 seconds for sync to complete, then check count
sleep 65

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/records?limit=1" \
  | grep -o '"total":[0-9]*'
# Expected: SAME total as before (1506) — NOT doubled
```

### Step 5 — Trigger vector indexing

> 🖥️ **On Screen:** Overview tab → Vector Index card → **Index Now**
> ✅ **Expected:** Progress bar moves from 0 → 1506 records indexed

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
# Expected: {"indexed": 1506, "skipped": 0}
# Note: runs in ~15 batches of 100
```

### Step 6 — Verify Qdrant collection created

```bash
COLL="sense_$(echo $PROJECT_ID | tr -d '-' | cut -c1-12)"
curl -s "http://localhost:6333/collections/$COLL" \
  | grep -o '"vectors_count":[0-9]*'
# Expected: "vectors_count":1506
```

### Step 7 — Set sync frequency to daily

```bash
curl -s -X PATCH \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/frequency" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"frequency": "daily"}'
# Expected: {"ok": true, "next_sync_at": "<24h from now>"}
```

---

## Scenario 49: Keka — AI Dashboard Generation (HR KPIs)

**Phase:** Keka HRIS
**Features:** AI layout generation from HR schema (`employees`, `departments`, `locations`, `job_titles`), headcount KPIs, department bar charts, gender/status pie charts, tenure table
**Requires:** Scenario 48 complete (1506 records synced + indexed)
**Time:** ~15 min

### Implementation Notes

The AI dashboard generator receives the full schema (table names + column names + types + record counts) for the project and asks the AI service to design an optimal dashboard layout. For Keka data, the AI should generate:

- **3+ KPI tiles:** Total Employees (955), Departments (55), Locations (23)
- **Bar chart:** employees grouped by `department` (top 10)
- **Bar chart:** employees grouped by `city` (top 10)
- **Pie chart:** employees by `employmentStatus` (active vs exited etc.)
- **Pie chart:** employees by `gender` (1=Male, 2=Female, 0=Other)
- **Table:** recent joiners (sorted by `joiningDate DESC`)
- **AI Insight card:** narrative about headcount distribution

The `generateAutoDashboard()` function in `apps/api/src/services/sense/dashboard-generator.ts` orchestrates this. If the AI service is down, a fallback rule-based layout is used.

### How to Test from UI (Step-by-Step)

#### UI Step 1 — Navigate to Dashboards Tab

> 🖥️ **Navigate to:** `http://localhost:3001/sense` → open the **Gruve HRIS** project
> 🖱️ **Action:** Click the **"Dashboards"** tab at the top of the project page
> ✅ **Expected:** Empty dashboards list (or any previously created dashboards)

#### UI Step 2 — Generate AI Dashboard

> 🖥️ **On Screen:** Dashboards tab
> 🖱️ **Action:** Click **"AI Generate"** button
> ✅ **Expected:** Spinner with "Generating dashboard…" message appears
> ✅ **Expected:** After 10–30 seconds, a new dashboard card appears with a name like "Gruve HRIS Overview" or "Employee Analytics"
> 🖱️ **Action:** Click the newly created dashboard card to open it

#### UI Step 3 — Verify Dashboard Components

> 🖥️ **On Screen:** Dashboard builder/viewer page
> ✅ **Expected:** Dashboard shows a grid of components generated by AI:
> | Component | Type | What to Look For |
> |-----------|------|-----------------|
> | Total Employees | KPI tile | Shows `955` |
> | Total Departments | KPI tile | Shows `55` |
> | Total Locations | KPI tile | Shows `23` |
> | Employees by Department | Bar chart | Bars with department names on X-axis |
> | Employees by City | Bar or Pie chart | Top cities as labels |
> | Employment Status | Pie chart | Slices for Active/Resigned/etc. |
> | Gender Distribution | Pie chart | Male/Female/Other proportions |
> | Recent Joiners | Table | Rows sorted by `joiningDate DESC` |
> | AI Insight | Text card | Narrative paragraph about headcount |

#### UI Step 4 — Interact with Charts

> 🖱️ **Action:** Hover over a bar in the "Employees by Department" chart
> ✅ **Expected:** Tooltip shows exact employee count for that department
> 🖱️ **Action:** Hover over pie chart slices
> ✅ **Expected:** Tooltip shows percentage and count

#### UI Step 5 — Edit a Component (Optional)

> 🖱️ **Action:** Click **"Edit Mode"** toggle (top-right)
> 🖱️ **Action:** Click the **pencil icon** (✏️) on any component
> ✅ **Expected:** ComponentEditModal opens with **Manual Config** and **AI Prompt** tabs
> 🖱️ **Action:** In the **AI Prompt** tab, type: `Show top 5 departments by employee count as a horizontal bar chart`
> 🖱️ **Action:** Click **"Generate"**
> ✅ **Expected:** Component config is updated with AI-generated SQL and chart settings

#### UI Step 6 — Share the Dashboard

> 🖥️ **On Screen:** Dashboard page header
> 🖱️ **Action:** Click **"Share"** button
> ✅ **Expected:** Share dialog appears with a public URL
> 🖱️ **Action:** Copy the URL → open in a new **incognito/private** browser tab
> ✅ **Expected:** Dashboard loads fully without login — all KPIs and charts visible
> ✅ **Expected:** "Powered by Gruveon Sense" footer visible

---

### How to Test via API (curl)

### Step 1 — Generate AI dashboard

> 🖥️ **On Screen:** Project detail → Dashboards tab
> 🖱️ **Action:** Click **AI Generate**
> ✅ **Expected:** Spinner "Generating dashboard…", then dashboard card appears with name like "Gruve HRIS Overview" or "Employee Analytics"

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
# Expected: {"ok": true, "dashboard": {"id": "...", "name": "...", "is_default": 1}}
```

### Step 2 — Open the dashboard

> 🖱️ **Action:** Click the generated dashboard card
> ✅ **Expected dashboard components (AI should generate these):**

| Component | Type | Expected Content |
|-----------|------|-----------------|
| Total Employees | KPI | `955` |
| Total Departments | KPI | `55` |
| Total Locations | KPI | `23` |
| Employees by Department | Bar chart | Bars per department name |
| Employees by City | Bar or Pie chart | Top cities |
| Employees by Employment Status | Pie chart | Active / Resigned / etc. |
| Employees by Gender | Pie chart | Proportions |
| Recent Joiners | Table | Latest joiningDate rows |
| AI Insight | Insight | e.g. "55% of employees are in…" |

### Step 3 — Verify KPI — Total Employees

```bash
# Find the KPI component ID for employees count
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID" \
  | grep -o '"component_type":"kpi"' | wc -l
# Expected: ≥3 KPI components

# Get data for first KPI
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$COMP_ID/data" \
  | grep -o '"value":[0-9]*'
# Expected for employees KPI: "value":955
```

### Step 4 — Verify bar chart: employees by department

> 🖥️ **On Screen:** Dashboard — bar chart component
> ✅ **Expected:** Real recharts `BarChart` rendered, NOT a placeholder icon
> ✅ **Expected:** X-axis shows department names (e.g. "Engineering", "Sales", "HR")
> ✅ **Expected:** Hover tooltip shows exact employee count per department

```bash
# API verify bar chart data
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/dashboards/$DASHBOARD_ID/components/$BAR_COMP_ID/data" \
  | grep -o '"label":"[^"]*"\|"value":[0-9]*' | head -20
# Expected: {"label":"Software Development", "value":120}, {"label":"Staff Augmentation", "value":85}, ...
```

### Step 5 — Verify pie chart: gender or employment status distribution

> ✅ **Expected:** Pie chart with colored slices + percentage labels + legend

### Step 6 — Verify AI insight card content

> ✅ **Expected:** Meaningful insight, e.g.:
> *"The engineering department has the highest headcount at ~22% of total employees. 78% of employees are based in India, primarily across Pune, Mumbai, and Bangalore. The median tenure is X years."*

### Step 7 — Share the HR dashboard

> 🖱️ **Action:** Dashboard header → **Share** → copy URL
> 🖱️ **Action:** Open URL in incognito tab
> ✅ **Expected:** Public dashboard shows all HR KPIs and charts — no login required
> ✅ **Expected:** "Powered by Gruveon Sense" footer visible

### Step 8 — Export HR dashboard as PDF

> 🖱️ **Action:** Dashboard header → **Export PDF**
> ✅ **Expected:** PDF downloaded named `Gruve HRIS Overview.pdf` (or similar)
> ✅ **Expected:** Audit log records `data.exported` action

---

## Scenario 50: Keka — AI Chat (HR Questions, Aggregates, Analysis)

**Phase:** Keka HRIS
**Features:** RAG over 1506 HR records indexed in Qdrant, SQL aggregate execution against `sense_records`, HR-domain question answering, multi-turn conversation with history
**Requires:** Scenario 48 complete (1506 records indexed in Qdrant)
**Time:** ~20 min

### Implementation Notes

The AI Chat for Keka data works exactly like Scenario 19–23 but with 1506 records instead of 13:
- Qdrant vector search retrieves relevant employee/dept/location records for each question
- AI generates SQL for aggregate queries (COUNT, AVG, GROUP BY)
- `isSafeQuery()` validates before execution
- `sqlResult` rows displayed inline in chat responses

**HR-specific SQL patterns expected:**
```sql
-- Headcount
SELECT COUNT(*) FROM sense_records WHERE table_id = '<employees-id>'

-- By department (grouped)
SELECT json_extract(data,'$.department') as dept, COUNT(*) as count
FROM sense_records WHERE table_id = '<employees-id>'
GROUP BY dept ORDER BY count DESC LIMIT 10

-- Average experience
SELECT AVG(CAST(json_extract(data,'$.totalExperienceInDays') AS REAL))/365 as avg_years
FROM sense_records WHERE table_id = '<employees-id>'

-- Joined in 2023
SELECT COUNT(*) FROM sense_records WHERE table_id = '<employees-id>'
AND json_extract(data,'$.joiningDate') LIKE '2023%'
```

**Chat panel title:** "Ask about Gruve HRIS"

### How to Test from UI (Step-by-Step)

#### UI Step 1 — Open AI Chat Panel

> 🖥️ **Navigate to:** `http://localhost:3001/sense` → open the **Gruve HRIS** project
> 🖱️ **Action:** Click the floating **"Ask"** button (bottom-right corner of the page)
> ✅ **Expected:** Chat panel slides open on the right side
> ✅ **Expected:** Panel title shows "Ask about Gruve HRIS"
> ✅ **Expected:** Suggested questions appear (auto-generated from the HR schema), e.g.:
>   - "How many employees are currently active?"
>   - "Which department has the most employees?"
>   - "What is the average experience of employees?"

#### UI Step 2 — Ask Headcount Questions

> 🖱️ **Action:** Type `How many total employees are in the system?` → press **Enter**
> ✅ **Expected:** AI responds with **955** (the total employee count from Keka)
> 🖱️ **Action:** Ask `How many employees have already left the company?`
> ✅ **Expected:** AI queries `exitStatus` field and returns a count of exited employees

#### UI Step 3 — Ask Department Analysis Questions

> 🖱️ **Action:** Type `Which department has the most employees?` → press **Enter**
> ✅ **Expected:** AI responds with the department name and count (e.g., "Software Development with 120 employees")
> 🖱️ **Action:** Type `List all departments and their employee count` → press **Enter**
> ✅ **Expected:** AI returns a markdown table or bullet list showing all departments with employee counts

#### UI Step 4 — Ask Location Analysis Questions

> 🖱️ **Action:** Type `How many employees are in each city?` → press **Enter**
> ✅ **Expected:** AI returns breakdown by city (Pune, Mumbai, Bangalore, etc.)
> 🖱️ **Action:** Type `Which location has the fewest employees?` → press **Enter**
> ✅ **Expected:** AI identifies the smallest location by headcount

#### UI Step 5 — Ask Experience & Tenure Questions

> 🖱️ **Action:** Type `What is the average employee experience in years?` → press **Enter**
> ✅ **Expected:** AI calculates `totalExperienceInDays / 365` and responds with a number like "~8.2 years"
> 🖱️ **Action:** Type `Who are the longest-serving employees?` → press **Enter**
> ✅ **Expected:** AI returns top 3–5 employees with names and experience in years

#### UI Step 6 — Ask Joining Date Questions

> 🖱️ **Action:** Type `How many employees joined in 2023?` → press **Enter**
> ✅ **Expected:** AI queries `joiningDate` and returns a count for 2023
> 🖱️ **Action:** Type `Show me employees who joined in the last 6 months` → press **Enter**
> ✅ **Expected:** AI returns a list with names and joining dates

#### UI Step 7 — Ask Job Title & Gender Questions

> 🖱️ **Action:** Type `What are the top 5 most common job titles?` → press **Enter**
> ✅ **Expected:** AI lists top job titles by frequency (e.g., "Software Engineer – 85", "Tech Lead – 42")
> 🖱️ **Action:** Type `What is the gender distribution across the company?` → press **Enter**
> ✅ **Expected:** AI parses `gender` field (1=Male, 2=Female, 0=Not specified) and returns percentages

#### UI Step 8 — Test Multi-Turn Conversation (Follow-Up)

> 🖱️ **Action:** Type `Which department has the most employees?` → press **Enter**
> *(Wait for AI to answer, e.g., "Software Development")*
> 🖱️ **Action:** Type (follow-up) `What is the average experience in that department?` → press **Enter**
> ✅ **Expected:** AI uses conversation history to understand "that department" refers to the previously mentioned department
> ✅ **Expected:** Returns the average experience filtered to that specific department

#### UI Step 9 — Verify Markdown Rendering

> ✅ **Expected:** Bullet list responses render as proper formatted bullets
> ✅ **Expected:** Table responses (markdown tables) render correctly as HTML tables
> ✅ **Expected:** Bold text (department names, employee names) renders as **bold**
> ✅ **Expected:** SQL result tables (if AI returns raw data) show in tabular format

---

### How to Test via API (curl)

### Step 1 — Open AI Chat

> 🖥️ **On Screen:** Project detail → click **Ask** button
> ✅ **Expected:** Panel opens with title "Ask about Gruve HRIS"
> ✅ **Expected:** Suggested questions appear (schema-based HR questions)

> **Typical suggested questions to expect:**
> - "How many employees are currently active?"
> - "Which department has the most employees?"
> - "What is the average experience of employees?"
> - "How many employees joined in 2024?"
> - "Show me employees by city"

### Step 2 — Headcount questions

> 🖱️ **Action:** Ask `How many total employees are in the system?`
> ✅ **Expected:** Answer says **955** (or close — may exclude exited employees depending on filter)

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many total employees are in the system?", "history": []}' \
  | grep -o '"answer":"[^"]*"' | head -c 200
# Expected: answer mentions 955
```

> 🖱️ **Action:** Ask `How many employees have already left the company (exitStatus = 2)?`
> ✅ **Expected:** AI queries the data and returns a count (should be many since the sample data shows `exitStatus: 2` for test employees)

### Step 3 — Department analysis

> 🖱️ **Action:** Ask `Which department has the most employees?`
> ✅ **Expected:** AI responds with the top department name and count, e.g. "Software Development with 120 employees"

> 🖱️ **Action:** Ask `List all departments and their employee count`
> ✅ **Expected:** Markdown table or bullet list with all 55 departments and counts

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "Which department has the most employees?", "history": []}' \
  | grep -o '"answer":"[^"]*"' | head -c 300
```

### Step 4 — Location analysis

> 🖱️ **Action:** Ask `How many employees are in each city?`
> ✅ **Expected:** Breakdown by city (Pune, Mumbai, Bangalore, etc.)

> 🖱️ **Action:** Ask `Which location has the fewest employees?`
> ✅ **Expected:** AI identifies the location with the minimum count

### Step 5 — Tenure and experience analysis

> 🖱️ **Action:** Ask `What is the average employee experience in years?`
> ✅ **Expected:** AI calculates average of `totalExperienceInDays / 365`, returns a number like "~8.2 years"

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "What is the average employee experience in years?", "history": []}' \
  | grep -o '"answer":"[^"]*"' | head -c 200
```

> 🖱️ **Action:** Ask `Who are the longest-serving employees (highest totalExperienceInDays)?`
> ✅ **Expected:** AI returns top 3–5 employees with their names and experience years

### Step 6 — Joining date analysis

> 🖱️ **Action:** Ask `How many employees joined in 2023?`
> ✅ **Expected:** AI queries `joiningDate` and returns a count for 2023

> 🖱️ **Action:** Ask `Show me employees who joined in the last 6 months`
> ✅ **Expected:** AI returns a list or count with names and joining dates

```bash
curl -s -X POST \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question": "How many employees joined in 2023?", "history": []}' \
  | grep -o '"answer":"[^"]*"' | head -c 200
```

### Step 7 — Job title analysis

> 🖱️ **Action:** Ask `What are the top 5 most common job titles?`
> ✅ **Expected:** AI lists the top job titles by frequency (e.g. "Software Engineer – 85", "Tech Lead – 42")

> 🖱️ **Action:** Ask `How many unique job titles exist?`
> ✅ **Expected:** Answer close to **473** (distinct job titles in the `job_titles` table)

### Step 8 — Gender diversity

> 🖱️ **Action:** Ask `What is the gender distribution across the company?`
> ✅ **Expected:** AI parses `gender` field (1 = Male, 2 = Female, 0 = Not specified) and returns percentages

### Step 9 — Follow-up multi-turn conversation

> 🖱️ **Action:** Ask `Which department has the most employees?`
> *(AI answers)*
> 🖱️ **Action:** Ask (follow-up) `What is the average experience in that department?`
> ✅ **Expected:** AI uses conversation history to identify "that department" from prior turn and filters accordingly

### Step 10 — Verify markdown rendering in HR responses

> ✅ **Expected:** Responses with lists render as proper bullet points
> ✅ **Expected:** Tables (if AI outputs markdown table) render correctly
> ✅ **Expected:** Bold department/employee names render as `**bold**`

### Step 11 — Verify suggested questions reload after clearing chat

> 🖱️ **Action:** Click trash icon to clear chat history
> ✅ **Expected:** Suggestions reload — HR-themed questions appear again
> ✅ **Expected:** `localStorage.getItem('sense_chat_${PROJECT_ID}')` returns `null` after clear

### Step 12 — Full Keka E2E flow summary verification

```bash
# Final state check
echo "=== Project overview ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/overview" \
  | grep -o '"records":[0-9]*\|"dashboards":[0-9]*\|"tables":[0-9]*\|"connectors":[0-9]*'

echo ""
echo "=== Audit log actions ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/audit?limit=20" \
  | grep -o '"action":"[^"]*"'

echo ""
echo "=== Index status ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/index/status" \
  | grep -o '"indexed":[0-9]*\|"total":[0-9]*\|"pending":[0-9]*'
```

> ✅ **Final expected state:**
> - `connectors: 1`, `tables: 4`, `records: 1506`, `dashboards: 1`
> - Vector index: `indexed: 1506`, `pending: 0`
> - Audit log contains: `sync.started`, `dashboard.created`
> - Dashboard accessible publicly via share link
> - AI Chat correctly answers all 10 question types above

---

## Scenario 51: Multi-Endpoint Connector — One Connection, Multiple Tables

**Phase:** Connector Flexibility
**Status:** ✅ Implemented
**Features:** Single HTTP connection (auth + base URL) → add multiple endpoint paths in Sense Configure modal → each path becomes a separate table; Keka Configure modal with Test Connection + Discover Endpoints + object checkbox list
**Time:** ~15 min

### Implementation Notes

The connector architecture follows a **2-layer pattern**:

| Layer | Where | What it stores | When created |
|-------|-------|---------------|-------------|
| **Connection** | `/connectors` page | Auth credentials + Base URL (no endpoint path required) | Once per external API |
| **Endpoints** | Sense project → Configure (⚙) modal | Multiple paths, each mapped to a table name | Per project, added flexibly |

**Key files:**
- `/connectors` page: `apps/web/src/app/(app)/connectors/page.tsx` — Endpoint Path field is now optional with hint about multi-endpoint in Sense
- Sense project page: `apps/web/src/app/(app)/sense/projects/[id]/page.tsx` — Configure modal per connector type:
  - **HTTP/Webhook**: `+ Add endpoint` rows (table name + path + data key)
  - **Keka HRIS**: Test Connection + Discover Endpoints + checkbox list of 10 known API paths
  - **Salesforce**: Org picker + comma-separated object names

**Design pattern (visual):**
```
CONNECTORS PAGE (/connectors)           SENSE PROJECT (Configure ⚙ modal)
┌────────────────────────────┐           ┌─────────────────────────────────────┐
│ Connection = Auth + Base URL│           │ HTTP → Multiple endpoint rows:      │
│                            │           │   /posts   → posts table            │
│ HTTP/Webhook:              │           │   /users   → users table            │
│ • Base URL (required)      │──────────▶│   /comments→ comments table         │
│ • Credentials              │           │   [+ Add Endpoint]                  │
│ • Endpoint (optional)      │           │                                     │
│                            │           │ Keka → Checkbox list:               │
│ Keka HRIS:                 │           │   ☑ employees  ☑ departments        │
│ • Base URL + Keys          │──────────▶│   ☑ locations  ☑ job_titles         │
│                            │           │   ☐ leave_types ☐ pay_groups        │
│ Salesforce:                │           │   [🔍 Discover] [🔌 Test]           │
│ • OAuth credentials        │──────────▶│   Object list: Account,Contact,...  │
└────────────────────────────┘           └─────────────────────────────────────┘
```

---

### How to Test from UI (Step-by-Step)

### Part A — HTTP/Webhook: One Connection → Multiple Endpoints

#### UI Step 1 — Create HTTP Connection on Connectors Page (Base URL only)

> 🖥️ **Navigate to:** `http://localhost:3001/connectors`
> 🖱️ **Action:** Click **"+ New Connection"** (top-right)
> 🖱️ **Action:** Select **HTTP / Webhook** from the connector list
> 🖱️ **Fill in:**
> | Field | Value |
> |-------|-------|
> | Connection Name | `JSONPlaceholder API` |
> | Authentication | Use existing or create new → **No Authentication** |
> | Base URL * | `https://jsonplaceholder.typicode.com` |
> | Endpoint Path | *(leave blank)* |
> | Data Key | *(leave blank)* |
>
> ✅ **Expected:** Hint box appears: *"Multiple endpoints? Just set the Base URL and credentials here. After adding this connection to a Sense project, click Configure on the connector card to add multiple endpoint paths — each becomes a separate table."*
> 🖱️ **Action:** Click **"Create Connection"**
> ✅ **Expected:** Connection `JSONPlaceholder API` appears in My Connections list — no endpoint path shown (that's fine)

#### UI Step 2 — Add Connection to a Sense Project

> 🖥️ **Navigate to:** `http://localhost:3001/sense` → open or create a project
> 🖱️ **Action:** Click **"+ Add Connector"** on Overview tab
> 🖱️ **Action:** Click **"My Connections"** tab → find `JSONPlaceholder API` → click **"Add"**
> ✅ **Expected:** Connector card appears on Overview tab with **Configure** and **Sync Now** buttons

#### UI Step 3 — Add Multiple Endpoints in Configure Modal

> 🖥️ **On Screen:** Connector card on Overview tab
> 🖱️ **Action:** Click **"Configure"** (⚙ icon)
> ✅ **Expected:** REST API config modal opens with Base URL pre-filled
> 🖱️ **Action:** Fill in the first endpoint row:
> | Table Name | Path | Data Key |
> |-----------|------|----------|
> | `posts` | `/posts` | *(blank)* |
>
> 🖱️ **Action:** Click **"+ Add endpoint"** to add a second row:
> | Table Name | Path | Data Key |
> |-----------|------|----------|
> | `users` | `/users` | *(blank)* |
>
> 🖱️ **Action:** Click **"+ Add endpoint"** to add a third row:
> | Table Name | Path | Data Key |
> |-----------|------|----------|
> | `comments` | `/comments` | *(blank)* |
>
> 🖱️ **Action:** Click **"Save Config"**
> ✅ **Expected:** Modal closes, config saved with 3 endpoints

#### UI Step 4 — Sync All 3 Endpoints at Once

> 🖥️ **On Screen:** Overview tab → connector card
> 🖱️ **Action:** Click **"Sync Now"**
> ✅ **Expected:** Status changes `idle` → `syncing` → `connected`
> ✅ **Expected:** After sync, record count shows total across all 3 tables

#### UI Step 5 — Verify 3 Tables in Data Tab

> 🖥️ **On Screen:** Click **"Data"** tab
> ✅ **Expected:** Schema table shows **3 tables** from the single connection:
> | Table | Expected Rows |
> |-------|--------------|
> | `posts` | 100 |
> | `users` | 10 |
> | `comments` | 500 |
>
> 🖱️ **Action:** Click each table to verify column schema is auto-detected:
>   - `posts`: `userId`, `id`, `title`, `body`
>   - `users`: `id`, `name`, `username`, `email`, `phone`, `website`
>   - `comments`: `postId`, `id`, `name`, `email`, `body`

#### UI Step 6 — Verify Relationships Detected Across Tables

> 🖥️ **On Screen:** **Overview** tab → Relationships card
> 🖱️ **Action:** Click **"Re-detect"**
> ✅ **Expected:** FK relationships detected:
>   - `posts.userId → users.id`
>   - `comments.postId → posts.id`

---

### Part B — Keka HRIS: Configure Modal with Test + Discover

#### UI Step 1 — Open Keka Configure Modal

> 🖥️ **Navigate to:** Sense project with a Keka connector (from Scenario 46)
> 🖥️ **On Screen:** Overview tab → Keka connector card
> 🖱️ **Action:** Click **"Configure"** (⚙ icon)
> ✅ **Expected:** Keka config modal opens with two buttons: **🔌 Test Connection** and **🔍 Discover Endpoints**

#### UI Step 2 — Test Connection

> 🖱️ **Action:** Click **"🔌 Test Connection"**
> ✅ **Expected:** Button shows spinner "Testing…"
> ✅ **Expected:** Green banner appears: `✅ Connected to Keka (4/4 endpoints reachable)`
> ✅ **Expected:** Object counts displayed:
> | Object | Count |
> |--------|-------|
> | employees | 968 |
> | departments | 55 |
> | locations | 23 |
> | job_titles | 471 |

#### UI Step 3 — Discover All Available Endpoints

> 🖱️ **Action:** Click **"🔍 Discover Endpoints"**
> ✅ **Expected:** Button shows spinner "Discovering…" (takes ~5 seconds — probes 10 endpoints)
> ✅ **Expected:** Checkbox list appears showing all 10 known Keka endpoints:
>
> | Endpoint | Category | Status | Records |
> |----------|----------|--------|---------|
> | ☑ employees | HRIS | ✅ | 968 |
> | ☑ departments | HRIS | ✅ | 55 |
> | ☑ locations | HRIS | ✅ | 23 |
> | ☑ job_titles | HRIS | ✅ | 471 |
> | ☐ leave_types | Time | ❌ Requires admin permission | 0 |
> | ☐ leave_balances | Time | ❌ Requires admin permission | 0 |
> | ☐ pay_groups | Payroll | ❌ Requires admin permission | 0 |
> | ☐ pay_cycles | Payroll | ❌ Not found | 0 |
> | ☐ goals | Performance | ❌ Requires admin permission | 0 |
> | ☐ asset_types | Assets | ❌ Requires admin permission | 0 |
>
> ✅ **Expected:** Accessible endpoints (✅) are auto-checked; blocked endpoints (❌) are greyed out and unchecked

#### UI Step 4 — Select/Deselect Objects to Sync

> 🖱️ **Action:** Uncheck `locations` (to exclude it from sync)
> 🖱️ **Action:** Check remains on: `employees`, `departments`, `job_titles`
> ✅ **Expected:** Save button shows **"Save (3 objects)"**

#### UI Step 5 — Save and Sync

> 🖱️ **Action:** Click **"Save (3 objects)"**
> ✅ **Expected:** Modal closes
> 🖱️ **Action:** Click **"Sync Now"** on the connector card
> ✅ **Expected:** Only the 3 selected objects are synced (employees + departments + job_titles)
> ✅ **Expected:** Data tab shows **3 tables** (not 4 — locations excluded)

#### UI Step 6 — Re-configure to Add More Objects Later

> 🖱️ **Action:** Click **"Configure"** (⚙) again
> 🖱️ **Action:** Check `locations` back on
> 🖱️ **Action:** Click **"Save (4 objects)"**
> 🖱️ **Action:** Click **"Sync Now"**
> ✅ **Expected:** Data tab now shows **4 tables** including `locations`

---

### Part C — Salesforce: Configure Modal with Object Selection

#### UI Step 1 — Open Salesforce Configure Modal

> 🖥️ **On Screen:** Sense project with a Salesforce connector → connector card
> 🖱️ **Action:** Click **"Configure"** (⚙ icon)
> ✅ **Expected:** Salesforce config modal opens with Org dropdown + Objects to Sync input

#### UI Step 2 — Select Objects and Use Presets

> 🖱️ **Action:** Select your Salesforce Org from the dropdown
> 🖱️ **Action:** Click **"CRM Core"** preset → fills `Account,Contact,Opportunity,Lead`
> 🖱️ **Action:** Manually add `,Case,Task` to the input
> 🖱️ **Action:** Click **"🔌 Test Connection"** → verify green banner
> 🖱️ **Action:** Click **"Save Config"** → then **"Sync Now"**
> ✅ **Expected:** Data tab shows **6 tables**: Account, Contact, Opportunity, Lead, Case, Task

---

### How to Test via API (curl)

#### Step 1 — HTTP: Create connection with no endpoint, add endpoints in Sense

```bash
# Create connection on connectors page (no endpoint path)
INSTANCE_ID=$(curl -s -X POST "http://localhost:4001/v1/connectors/instances" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "connectorId": "http",
    "name": "JSONPlaceholder Multi",
    "credentialId": "'$CRED_ID'",
    "config": { "baseUrl": "https://jsonplaceholder.typicode.com" }
  }' | jq -r '.instance.id')

# Add to Sense project
CONN_ID=$(curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "JSON Multi", "connector_type": "rest_api", "config": {}}' \
  | jq -r '.connector.id')

# Configure with 3 endpoints
curl -s -X PUT "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONN_ID/config" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "config": {
      "baseUrl": "https://jsonplaceholder.typicode.com",
      "authType": "none",
      "endpoints": [
        { "name": "posts",    "path": "/posts" },
        { "name": "users",    "path": "/users" },
        { "name": "comments", "path": "/comments" }
      ]
    }
  }' | jq .

# Sync → 3 tables created from 1 connection
curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONN_ID/sync" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'
```

#### Step 2 — Keka: Discover endpoints + select objects

```bash
# Discover all available endpoints
curl -s -X POST "http://localhost:4001/v1/sense/keka/discover-endpoints" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "base_url": "https://gruve.keka.com",
    "client_id": "2d58db66-c0fc-4b60-b06e-8712c2820237",
    "client_secret": "F5yg4ZKNBDLMq2twgVmR",
    "api_key": "vyEKlx_YzkXBqYFXTkwsKrmbxBukJv1jI_9Qny6VHPg="
  }' | jq '{accessibleCount, totalProbed, accessible: [.endpoints[] | select(.accessible) | .key]}'
# Expected: {"accessibleCount": 4, "totalProbed": 10, "accessible": ["employees","departments","locations","job_titles"]}

# Select only 2 objects to sync
curl -s -X PATCH "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/keka-objects" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"objects": ["employees", "departments"]}'
# Expected: {"success": true, "objects": ["employees","departments"]}

# Sync → only 2 tables synced
curl -s -X POST "http://localhost:4001/v1/sense/projects/$PROJECT_ID/connectors/$CONNECTOR_ID/sync" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'
```

#### Step 3 — Verify total tables from single connection

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/sense/projects/$PROJECT_ID/tables" \
  | jq '[.tables[].name]'
# Expected for HTTP: ["posts", "users", "comments"]
# Expected for Keka (2 selected): ["employees", "departments"]
```

---

### Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| No Configure button on connector card | Connector type not `rest_api`, `salesforce`, or `keka` | Only these 3 types have Configure modals; CSV connectors use Upload CSV instead |
| Configure button missing for Keka | Old frontend code cached | Hard-refresh (Ctrl+Shift+R) the browser |
| Test Connection shows "Request failed" | Keka credentials not in connector config | Credentials must be stored in the connector's `config` JSON (set during add connector step) |
| Discover Endpoints takes 10+ seconds | Keka rate limiting | Normal — probes 10 endpoints with 200ms delay each ≈ 5 seconds total |
| Blocked endpoints show "Requires admin permission" | Standard Keka API key | Expected — Time/Payroll/Performance/Assets need elevated roles in Keka admin panel |
| Only 1 table after sync despite 3 endpoints | Config not saved before sync | Click **Save Config** before clicking **Sync Now** |
| Endpoint Path blank on Connectors page | Intentional — endpoints added in Sense | This is the recommended flow for multi-endpoint APIs |

---

## Quick Regression Checklist

After any code change to Sense, run through this 5-minute checklist:

```
[ ] Project creates and deletes cleanly
[ ] CSV upload produces correct record count
[ ] Schema shows correct column types
[ ] Sync Now button triggers and completes
[ ] Dashboard generates with ≥1 chart component
[ ] Charts render as real recharts (not placeholder icons)
[ ] Dashboard Edit mode: add/drag/resize/delete components work
[ ] Dashboard AI Prompt: type natural language → Generate → Apply → data renders
[ ] Dashboard AI Prompt: bad prompt → error + suggestions shown (not crash)
[ ] AI Chat returns a non-empty answer
[ ] Share link accessible in incognito without login
[ ] Revoked share token returns 404
[ ] Audit log records the sync action
[ ] Data catalog finds tables by name
[ ] No unhandled 500 errors in API logs
```

### Keka-specific checks

```
[ ] POST /v1/sense/keka/test-connection returns {"ok": true} with gruve.keka.com credentials
[ ] Keka connector type appears in Add Connector dropdown (icon 👥)
[ ] Sync creates 4 tables: employees / departments / locations / job_titles
[ ] Employee record count = 955 after first sync
[ ] Re-sync does NOT duplicate records (idempotent)
[ ] "How many employees?" chat question returns 955 or close
[ ] Department bar chart renders with real department names on X-axis
[ ] Wrong client_secret returns HTTP 422 with "unauthorized_client" error
[ ] Keka Configure button (⚙) visible on connector card
[ ] Keka Test Connection shows green banner with 4/4 endpoints
[ ] Keka Discover Endpoints shows 10 endpoints with ✅/❌ status
```

### Multi-endpoint connector checks

```
[ ] HTTP connection created with Base URL only (no endpoint path) — succeeds
[ ] Hint text visible on Connectors page: "Multiple endpoints? ..."
[ ] Configure (⚙) button visible on REST API connector card in Sense
[ ] 3 endpoints added in Configure modal → Save → Sync → 3 tables appear in Data tab
[ ] Keka Configure → Discover → checkbox select → Save → only selected objects sync
```

---

## Known Limitations (Not Bugs)

| Limitation | Notes |
|------------|-------|
| Google Sheets connector | Stub only — requires OAuth setup |
| PostgreSQL connector | Stub only — requires `pg` package |
| ER Diagram | SVG-only, no pan/zoom interaction |
| Chart PDF | PDF export renders chart as text placeholder (wkhtmltopdf limitation) |
| Irregular plurals | Heuristic FK detection may miss: person→people, child→children |
| Vector indexing | Silently skips if no vector connector configured |
| Large record sets | `resolveTimeSeries` capped at 90 data points |
| Keka leave/time endpoints | Require HR Admin role — excluded from default sync (`/time/leavetypes`, `/time/leavebalance` return 403 with standard API key) |
| Keka nested objects | `jobTitle`, `reportsTo`, `groups[]` are nested JSON in employee records — AI schema describes them as type `string` (stored as serialized JSON) |
| Keka rate limit | 50 req/min — connector adds 300ms delay between pages; syncing 955 employees (~10 pages) takes ~3 seconds |
| Keka token cache | In-memory only — restarts the API server will re-fetch a new token on next sync (no extra setup needed) |
