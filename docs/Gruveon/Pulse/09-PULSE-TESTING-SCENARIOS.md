# Gruveon Pulse — Testing & Demo Scenarios

> **Test Gmail Account:** `gruvesid@gmail.com`
> **Last Updated:** March 22, 2026 (Session 11 — Scenarios 9–21 completed; Contacts view fix, Action Items CRUD + auto-create from summary)
> **Purpose:** End-to-end testing guide covering the full Pulse flow — Gmail connect → live email sync → AI dashboard builder → health monitoring → GDPR → enterprise features.
> **Status Key:** ✅ Done | 🔄 In Progress | ⏳ Pending

---

## How Pulse Works (Quick Recap)

```
Gmail / Outlook
      ↓  (OAuth connect via Connectors Hub)
Pulse Project
      ↓  (BullMQ ingest every 4h or manual)
Email stored → Signals extracted → Sentiment scored → Health computed
      ↓
Dashboard Builder
      ↓  (natural language prompt → AI → render)
KPI Tile | Table | Chart | Insight Text  (auto-refresh every 10 min)
      ↓
Alerts → Slack / Teams / Email → CRM push → Action Items
```

---

## Progress Tracker

| # | Title | Tier | Status |
|---|-------|------|--------|
| 1 | Gmail + Outlook Connect, First Ingest, Ingest Log, Pause/Resume | Foundation | ✅ |
| 2 | Live Signal Detection — All 10 Subtypes, Sentiment, Velocity, Competitor Signals | Signal Engine | ✅ |
| 3 | Health Score KPI Dashboard | Dashboard | ✅ |
| 4 | Client Satisfaction Insight | Dashboard | ✅ |
| 5 | Project Risk Report Table | Dashboard | ✅ |
| 6 | Sentiment Trend Chart | Dashboard | ✅ |
| 7 | RED Alert & Notification Config | Alerts | ✅ |
| 8 | Custom Signal Rules | Rules Engine | ✅ |
| 9 | Compare Multiple Projects | Comparative | ✅ |
| 10 | Full Executive Intelligence Dashboard | Master Demo | ✅ |
| 11 | Email Pagination, Search & Drill-Down | Email UX | ✅ |
| 12 | Body Masking & Email Privacy (mask_emails) | Privacy | ✅ |
| 13 | ReDoS Protection on Custom Rule Regex | Security | ✅ |
| 14 | Compare Page — Max 6 Project Cap | Comparative | ✅ |
| 15 | Signal Feedback & Accuracy Stats | ML Feedback | ✅ |
| 16 | Webhook URL Validation (Slack / Teams) | Alerts | ✅ |
| 17 | GDPR Data Erasure — Complete | Compliance | ✅ |
| 18 | AI Chat (RAG over Project Emails) | AI Chat | ✅ |
| 19 | Executive Summary Generation & PDF Export | Reporting | ✅ |
| 20 | Contacts View — Aggregated by Sender | CRM | ✅ |
| 21 | Action Items from Signals & Summaries | Workflow | ✅ |
| 22 | Notes on Emails & Signals | Collaboration | ✅ |
| 23 | SLA Rules & Response Time Monitoring | SLA | ✅ |
| 24 | Data Retention & Auto-Purge | Data Mgmt | ✅ |
| 25 | Command Center — Multi-Project Overview | Enterprise | ✅ |
| 26 | Frontend Auth Token Caching & Rate-Limit Resilience | Infrastructure | ✅ |

---

## Environment

| Service | URL |
|---------|-----|
| Web UI | http://localhost:3001 |
| API | http://localhost:4001 |
| AI Service | http://localhost:8001 |

**Get API token (use your user ID):**
```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo $TOKEN

# Set project ID shortcut (update after creating project)
PROJECT_ID="your-project-uuid-here"
```

---

## Scenario 1: Gmail Connect & First Ingest ✅

**Tier:** Foundation
**Features:** Gmail OAuth2, Outlook OAuth2, Connectors Hub, Pulse project creation, BullMQ ingest worker, ingest log, pause/resume, scheduled ingest
**Test Account:** `gruvesid@gmail.com`
**Updated:** Session 6 — full screen-by-screen UI walkthrough added

> **How to read this scenario**
> Each step shows:
> - 🖥️ **On Screen** — what you see in the browser
> - 🖱️ **Action** — what to click / type
> - ✅ **Expected result** — what should happen
> - 🔍 **API verify** — optional curl to confirm via API

---

### PRE-REQUISITE A — Gmail: Google Cloud Console Setup (one-time)

1. Open [https://console.cloud.google.com/](https://console.cloud.google.com/)
2. Create a new project → name it `Gruveon Dev`
3. Left sidebar → **APIs & Services → Library** → search **"Gmail API"** → Enable
4. Left sidebar → **APIs & Services → Credentials**
5. Click **+ Create Credentials → OAuth 2.0 Client ID**
6. Application type: **Web application**, Name: `Gruveon Pulse Local`
7. Under **Authorized redirect URIs** → add:
   ```
   http://localhost:4001/v1/connectors/oauth2/callback/gmail
   ```
8. Copy **Client ID** and **Client Secret**

### PRE-REQUISITE B — Gmail: Add OAuth Credentials to `.env`

```env
OAUTH_GMAIL_CLIENT_ID=YOUR_CLIENT_ID_FROM_GOOGLE_CLOUD
OAUTH_GMAIL_CLIENT_SECRET=YOUR_CLIENT_SECRET_FROM_GOOGLE_CLOUD
```

Restart API: `pnpm dev` in `apps/api/`

### PRE-REQUISITE C — Gmail: OAuth Consent Screen

1. Google Cloud Console → **APIs & Services → OAuth consent screen**
2. User Type: **External** → App name: `Gruveon Pulse`
3. Scopes: add `https://www.googleapis.com/auth/gmail.readonly`
4. Test users: add `gruvesid@gmail.com`

### PRE-REQUISITE D — Outlook (Azure AD) Setup (one-time, optional)

1. Go to [https://portal.azure.com/](https://portal.azure.com/) → **Azure Active Directory → App registrations → New registration**
2. Name: `Gruveon Pulse Outlook`, Supported account types: **Multitenant**
3. Under **Redirect URIs**, add:
   ```
   http://localhost:4001/v1/connectors/oauth2/callback/outlook
   ```
4. Copy **Application (client) ID** → this is your `OAUTH_OUTLOOK_CLIENT_ID`
5. Go to **Certificates & secrets → New client secret** → copy value → `OAUTH_OUTLOOK_CLIENT_SECRET`
6. Go to **API permissions → Add permission → Microsoft Graph → Delegated**: add `Mail.Read`, `offline_access`, `User.Read`
7. Add to `.env`:
   ```env
   OAUTH_OUTLOOK_CLIENT_ID=YOUR_AZURE_CLIENT_ID
   OAUTH_OUTLOOK_CLIENT_SECRET=YOUR_AZURE_CLIENT_SECRET
   ```
8. Restart API

---

---

## PART A — Connect Gmail

---

### Step 1 — Navigate to Connectors Hub

🖥️ **On Screen:** Left sidebar navigation → click **"Connectors"**

You land on the Connectors page. It has two tabs at the top:
- **My Connectors** — shows your connected accounts
- **Marketplace** (or Add Connector) — shows all available connectors

🖱️ **Action:** If the page shows "No connectors yet", you are in the right place. Click the **Marketplace / Add Connector** tab.

---

### Step 2 — Find and Click the Gmail Connector

🖥️ **On Screen:** A grid of connector cards. Each card shows an icon, name, category badge, and a **"Connect"** button.

🖱️ **Action:**
1. In the search box at the top, type `Gmail`
2. Find the Gmail card
3. Click the **"Connect"** button on the Gmail card

A dialog/modal opens titled something like **"Connect Gmail"** or the connector name.

🖱️ **Action in the form:**
- **Name field:** Enter `gruvesid Gmail` (this is just a label for your reference)
- Click the **"Connect with Google"** button

✅ **Expected:** A Google OAuth popup opens in a new browser window.

> ⚠️ If the popup is blocked: click the browser's popup-blocked icon in the address bar and allow popups for `localhost:3001`.

---

### Step 3 — Authorize Google Account

🖥️ **On Screen (Google popup):**
- Google's "Choose an account" screen
- Then "Grant permissions" screen showing `gmail.readonly` scope

🖱️ **Action:**
1. Select `gruvesid@gmail.com`
2. Review permissions — click **"Allow"**
3. The popup closes automatically

✅ **Expected back in Gruveon:**
- Connector card for `gruvesid Gmail` now shows a **green dot** and **"Active"** status badge
- The connector appears in the **My Connectors** tab

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/connectors/instances?connectorId=gmail" | jq '.[0]'
```
Expected: `{ "id": "...", "name": "gruvesid Gmail", "isActive": true }`

> ⚠️ If you see **"Access blocked"**: Go to Google Cloud Console → APIs & Services → OAuth consent screen → Test users → add `gruvesid@gmail.com`.

---

### Step 1b — (Optional) Connect Outlook Instead

🖱️ **Action:**
1. Connectors Marketplace → find the **Outlook** connector → click **"Connect"**
2. Enter a name (e.g. `Work Outlook`)
3. Click **"Sign in with Microsoft"** → authorize in the Microsoft popup
4. Connector shows **Active**

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/connectors/instances?connectorId=outlook" | jq '.[0].isActive'
```
Expected: `true`

---

## PART B — Create a Pulse Project

---

### Step 4 — Navigate to Pulse

🖥️ **On Screen:** Left sidebar → click **"Pulse"**

You land on the Pulse projects list page. The header reads:

> **Pulse** — *Project signal intelligence — monitor client emails for escalation, sentiment, and risk.*

If no projects exist yet you'll see an empty state:
- Mail icon
- "No projects yet"
- "Create First Project" button

🖱️ **Action:** Click **"New Project"** (top-right) or **"Create First Project"** (empty state).

---

### Step 5 — Wizard Step 1: Account Details

🖥️ **On Screen:** A 3-step modal titled **"New Pulse Project"**

At the top is a step indicator:
```
[ 1 Account Details ] ──── [ 2 Email Source ] ──── [ 3 Alerts & Signals ]
```
Step 1 is active (highlighted).

🖱️ **Fill in the fields:**

| Field | Value | Notes |
|-------|-------|-------|
| **Project name** *(required)* | `gruvesid Inbox Monitor` | Shows as the card title in the project list |
| **Client / Account name** *(optional)* | `Gruve Internal` | Displayed on the project card below the name |
| **Description** *(optional)* | `Monitor incoming emails for signals` | Internal note only |
| **Account priority** *(required)* | Click **"Tier 1 — Critical"** | This sets the colored priority badge |

The 3 priority buttons are:
- 🔴 **Tier 1 — Critical**
- 🟡 **Tier 2 — Standard**
- ⚫ **Tier 3 — Low**

Selected button gets a primary-colored border.

🖱️ **Action:** Click **"Next →"** (bottom-right of dialog)

✅ **Expected:** Step 2 becomes active. Step 1 shows a ✅ checkmark icon.

---

### Step 6 — Wizard Step 2: Email Source

🖥️ **On Screen:** Step 2 — Email Source

**Provider toggle at the top:**
```
[ Gmail ]   [ Outlook ]
```

🖱️ **Fill in the fields:**

**1. Email provider:** Click **"Gmail"** (already selected by default)

**2. Gmail connector** *(required)*:
- A dropdown appears labeled **"Gmail connector"**
- Click the dropdown → select **"gruvesid Gmail"** (the connector you created in Step 2)
- If the dropdown shows: *"No Gmail connectors found. Add one in Connectors first."* → go back to Part A

**3. Email Filter section** (rounded bordered box labeled "EMAIL FILTER"):

| Field | Recommended value | What it does |
|-------|------------------|--------------|
| Monitor emails from (sender) | *(leave blank)* | Filter to one sender only — blank = all |
| Subject contains keyword | *(leave blank)* | Keyword filter on subject — blank = all |
| Max emails per sync | `100` | How many emails to fetch per ingest run (10–200) |

**4. Advanced: override with manual query** (optional):
- Click the "Advanced: override with manual query" toggle link to expand
- This reveals a monospace input where you can type Gmail search syntax directly
- Example: `is:inbox after:2026/01/01` — only inbox emails after Jan 2026
- The **Query preview** box below updates in real-time showing the full constructed query

**Query examples:**

| Query | Effect |
|-------|--------|
| `is:inbox` | Only inbox (excludes Sent, Spam, Drafts) |
| `from:client@example.com` | Only from a specific sender |
| `subject:project` | Only emails with "project" in subject line |
| *(blank)* | All mail in the mailbox |

🖱️ **Action:** Leave all optional fields blank for a full test. Click **"Next →"**

✅ **Expected:** Step 3 becomes active.

---

### Step 7 — Wizard Step 3: Alerts & Signals

🖥️ **On Screen:** Step 3 — Alerts & Signals

**Health thresholds** section (bordered box labeled "HEALTH THRESHOLDS"):
Three number inputs in a row:

| Field | Default | Meaning |
|-------|---------|---------|
| Window (days) | `7` | How many days of data to look at when computing health |
| 🟡 Amber at | `3` | Turn amber if ≥ 3 escalation signals in the window |
| 🔴 Red at | `5` | Turn red if ≥ 5 escalation signals in the window |

> **Tip for testing:** Set Amber at `1` and Red at `2` so even a single test email triggers a health change.

**Alert recipients** field:
- Enter `gruvesid@gmail.com` (or leave blank — you'll be notified by default)
- This email receives a branded RED alert when health turns red

**Project summary** section (bottom of dialog):
A read-only preview box confirms:
```
Project:   gruvesid Inbox Monitor
Client:    Gruve Internal
Priority:  Tier 1 – Critical
Provider:  Gmail
Query:     (all inbox emails)
Amber at:  3 escalations
Red at:    5 escalations
```

🖱️ **Action:** Click **"Create project"** (primary button, bottom-right)

The button shows a spinner briefly while creating. The dialog closes.

✅ **Expected:** You are redirected to the new project's detail page **OR** the project now appears as a card on the Pulse projects list.

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects | jq '.projects[] | {id, name, connectorId, status}'
```
Expected: your project is listed with `"status": "active"`

---

## PART C — Project Detail Page

---

### Step 8 — Explore the Project Detail Page

🖥️ **On Screen:** Project detail page (e.g. `Gruve Pulse`)

---

#### Page Header

```
← [Back]   Gruve Pulse   [Tier 2 — Growth]
           Last ingested: 3/10/2026, 4:00:37 PM
```

| Element | Description |
|---------|-------------|
| ← Back arrow | Returns to the Pulse projects list |
| Project name | Large heading — the name you gave the project |
| Priority badge | Colored pill — `Tier 1 — Critical` (red) · `Tier 2 — Growth` (amber) · `Tier 3 — Low` (gray) |
| Last ingested | Timestamp of the most recent successful email sync |

---

#### Action Buttons — Exact Left-to-Right Order

The buttons appear in this fixed order across the top of the page (matching the live screenshot):

```
[ ↓ CSV ]  [ ↓ PDF ]  [ ✨ Summary ]  [ ⚡ Health ]  [ ⏸ Pause ]  [ ⊞ Dashboards ]  [ ⚙ Re-extract signals ]  [ 🔄 Ingest emails ]
```

| Order | Button | When to click | What it does |
|-------|--------|---------------|--------------|
| Left 1 | **↓ CSV** | After ingest | Downloads all emails + signals as a `.csv` spreadsheet |
| Left 2 | **↓ PDF** | After signals extracted | Downloads a branded PDF report of the project |
| Left 3 | **✨ Summary** | After signals extracted | AI writes an executive summary — risk themes + suggested actions |
| Left 4 | **⚡ Health** | ← **Step 3** — after Re-extract | Recomputes the GREEN / AMBER / RED health score from current signals |
| Left 5 | **⏸ Pause** | Any time | Stops the automatic 4-hour ingest scheduler — button becomes **▶ Resume** |
| Left 6 | **⊞ Dashboards** | After setup complete | Opens the AI Dashboard Builder for this project |
| Right 2 | **⚙ Re-extract signals** | ← **Step 2** — after Ingest | Scans every stored email and runs signal + sentiment extraction |
| Right 1 | **🔄 Ingest emails** | ← **Step 1** — always first | Connects to Gmail/Outlook and fetches new emails into the project |

> **New to this project? Use the buttons in this order:**
>
> **① 🔄 Ingest emails** → **② ⚙ Re-extract signals** → **③ ⚡ Health** → *(optionally)* **✨ Summary** → **⊞ Dashboards**

---

#### Getting Started Checklist

When a project has no data, a checklist card appears automatically below the Account overview. It mirrors the button workflow above:

```
✅ 1. Connect email source    — Gmail connected
☐  2. Ingest emails           — Click 'Ingest emails' to fetch emails      [🔄 Ingest now]
☐  3. Extract signals         — Click 'Re-extract signals' to analyse      [⚙ Re-extract]
☐  4. Compute health score    — Run health computation after signals        [⚡ Compute]
```

Each row has an inline shortcut button (same action as the top buttons). As steps complete, rows get a ✅ green checkmark and strikethrough. The checklist disappears once all 4 steps are done.

---

#### Account Overview Card

The **Account overview** card shows your project's configuration at a glance:

| Field | Example (live screenshot) |
|-------|--------------------------|
| Client / account | `Not set` (italic, muted) |
| Priority tier | `Tier 2 — Growth` (amber badge) |
| Email source | `Gmail` |
| Search / filter query | `is:inbox` (monospace code block) |
| Max emails per poll | `100` |

Click **✏️ Edit** (top-right of the card) to change client name, priority, search query, competitor names, Salesforce connector ID, or monitoring contact email.

---

#### KPI Stats Grid (5 tiles)

The 5 metric tiles are shown below the Account overview card:

```
┌─────────────────┬──────────────────┬──────────────┬─────────────────┬──────────────────┐
│      100        │       16         │      0       │       13        │      0.03        │
│ Emails ingested │  Escalations     │    Risks     │  Appreciation   │  Avg sentiment   │
│   (white)       │  (amber)         │  (red)       │  (green)        │  (white)         │
└─────────────────┴──────────────────┴──────────────┴─────────────────┴──────────────────┘
```

> Numbers above are from the live `Gruve Pulse` project (verified Session 6 — 100 emails, 16 escalations, 13 appreciation signals, avg sentiment +0.03).

These tiles update automatically after each **Ingest** + **Re-extract** cycle. They will all show `0` until you complete Steps 1 and 2.

---

### Step 9 — Trigger First Ingest (Button: 🔄 Ingest emails — rightmost)

🖱️ **Action:** Click the **"🔄 Ingest emails"** button — the **rightmost** button in the action row (blue primary button, RefreshCw icon)

> **Why rightmost?** The button order is designed left-to-right by output type (export → AI → health → settings → action). Ingest is the trigger that starts everything, so it sits at the far right for quick access.

🖥️ **On Screen while ingesting:**
- The "Ingest emails" button shows a spinning loader and is disabled
- A loading indicator may appear

⏱️ **Wait:** Ingest typically takes 5–30 seconds depending on how many emails are in the mailbox.

🖥️ **On Screen after ingest completes:**
- The button returns to normal (no spinner)
- **Getting started checklist** item 2 ("Ingest emails") gets a green ✅ checkmark and strikethrough
- The header timestamp updates: "Last ingested: just now"
- **KPI stats grid** updates: `Emails ingested: 25` (or however many were found)

✅ **Expected screen state after ingest:**
```
✅ 1. Connect email source  — gruvesid Gmail connected
✅ 2. Ingest emails         — 25 emails ingested
☐  3. Extract signals       — Click 'Re-extract signals' to analyse existing emails [Re-extract]
☐  4. Compute health score  — Run health computation once you have signals [Compute]
```

🔍 **API verify:**
```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest \
  -d '{"sync": true}' | jq '{newCount, skippedCount, error}'
```
Expected: `{ "newCount": 25, "skippedCount": 0, "error": null }`

> `sync: true` — waits for ingest to finish and returns counts.
> `sync: false` (default UI behavior) — queues a BullMQ job immediately.

---

### Step 10 — Check the Ingest Log

🖥️ **On Screen:** Scroll down the project detail page to find the **ingest history** section (or check via API).

Each log entry shows:
- **Status:** `success` (green dot) or `failed` (red dot)
- **New:** number of new emails stored
- **Skipped:** number of duplicates skipped
- **Duration:** time taken (e.g. `4.2s`)
- **Date:** when it ran

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest-log \
  | jq '.log[0] | {status, new_count, skipped_count, error_message, started_at, completed_at}'
```
Expected:
```json
{
  "status": "success",
  "new_count": 25,
  "skipped_count": 0,
  "error_message": null,
  "started_at": "2026-03-16T10:00:00.000Z",
  "completed_at": "2026-03-16T10:00:05.000Z"
}
```

---

### Step 11 — View Emails in the Project

🖥️ **On Screen:** Scroll down the project detail page. You'll see the emails list section showing a table/list of ingested emails:

Each email row shows:
- Sender name
- Subject line (truncated)
- Received date
- Signal badges (empty until extraction runs)
- Sentiment indicator (empty until extraction runs)

🖱️ **Action:** Click any email row

✅ **Expected:** A **slide panel** opens from the right side of the screen showing:
- Email subject (bold heading)
- Sender + date
- Full email body (scrollable)
- Signal badges section (empty for now — will populate after Scenario 2)
- Sentiment section (empty for now)

Click the **×** or click outside to close the panel.

---

### Step 12 — Verify Stats Cards

🖥️ **On Screen (KPI stats grid):**
```
Emails ingested: 25  |  Escalations: 0  |  Risks: 0  |  Appreciation: 0  |  Avg sentiment: 0
```

Signal counts are 0 because signals haven't been extracted yet — that's Scenario 2.

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  | jq '.stats | {emailCount, escalationCount, riskCount, appreciationCount, avgSentiment}'
```
Expected:
```json
{ "emailCount": 25, "escalationCount": 0, "riskCount": 0, "appreciationCount": 0, "avgSentiment": 0 }
```

---

### Step 13 — Compute Health Score (Button: ⚡ Health — 4th from left)

🖱️ **Action:** Click the **"⚡ Health"** button — the **4th button from the left** in the action row (Activity icon, labeled "Health")

🖥️ **On Screen:**
- Button briefly shows spinner
- A new **Account health card** appears (or updates if already visible):
  - Large colored badge: `GREEN` (80%) or `AMBER` or `RED`
  - Pulsing circle indicator (red if RED status)
  - Factor breakdown: Escalation factor / Sentiment factor / Delay factor
  - "Computed just now" timestamp

✅ **Expected:** Health shows `GREEN` initially (0 escalations = no risk).

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health \
  | jq '{score:.score, scoreNumeric:.history[-1].score_numeric}'
```
Expected: `{ "score": "green", "scoreNumeric": 100 }`

---

### Step 14 — Back to Project List — Verify Card

🖱️ **Action:** Click the ← back arrow at the top of the project detail page.

🖥️ **On Screen (Pulse projects list):**

Your project card now shows:
```
┌──────────────────────────────────────────────────────────┐
│  🟢 [Activity icon]  gruvesid Inbox Monitor              │
│  [TIER 1]  Gruve Internal · GREEN · Gmail                │
│  Last ingested: just now                                 │
│                                         [Ingest] [>]    │
└──────────────────────────────────────────────────────────┘
```

Key badges to verify:
- **Health badge** — colored text: `GREEN` / `AMBER` / `RED`
- **Connector badge** — `Gmail` or `Outlook`
- **Priority badge** — `TIER 1` / `TIER 2` / `TIER 3`

---

### Step 15 — Pause and Resume the Project

🖥️ **On Screen:** Navigate back into the project detail page.

🖱️ **Action: Pause** — Click the **"Pause"** button (⏸ icon) in the top action row.

✅ **Expected:**
- Button changes to **"Resume"** (▶ icon)
- A **"Paused"** amber badge appears next to the project name in the header
- API confirms: `"status": "paused"`

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID | jq '.status'
# Expected: "paused"
```

> **What pausing does:** The 4-hour automatic ingest scheduler skips paused projects. No new emails will be fetched until resumed. Manual ingest via the button is also blocked.

🖱️ **Action: Resume** — Click **"Resume"** button.

✅ **Expected:**
- Button returns to **"Pause"**
- "Paused" badge disappears
- `"status": "active"`

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID | jq '.status'
# Expected: "active"
```

---

### Step 16 — Run Second Ingest (Verify Deduplication)

🖱️ **Action:** Click **"Ingest emails"** again on the same project.

✅ **Expected:**
- Ingest completes with `newCount: 0, skippedCount: 25`
- Email count on the stats card stays at 25 (no duplicates added)
- Ingest log shows a new entry with `new_count: 0`

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest \
  -d '{"sync": true}' | jq '{newCount, skippedCount}'
```
Expected: `{ "newCount": 0, "skippedCount": 25 }` — dedup is working via `message_id`.

---

### Step 1b (Outlook) — Create Pulse Project from Outlook Connector

If you connected an Outlook account in Step 1b, create a second project for it:

🖱️ **Action:** Pulse → **"New Project"** → Wizard Step 2 → click **"Outlook"** provider tab → select your Outlook connector instance.

In the **Email Filter** section:
- **Folder field:** Enter `Inbox` (Outlook folder name, case-sensitive)
- Leave other fields blank

🔍 **API verify (after creating):**
```bash
OUTLOOK_CONN_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/connectors/instances" | jq -r '[.[] | select(.connectorId=="outlook")][0].id')

curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects \
  -d "{
    \"name\": \"Outlook Inbox Monitor\",
    \"connectorId\": \"outlook\",
    \"connectorInstanceId\": \"$OUTLOOK_CONN_ID\",
    \"config\": {\"folder\": \"Inbox\"}
  }" | jq '{id, name, connectorId}'
```

---

### ✅ Scenario 1 Complete When:

**Connectors:**
- [ ] Gmail connector shows **Active** (green dot in My Connectors)
- [ ] OAuth consent screen accepted without errors

**Project creation:**
- [ ] Project visible in Pulse list with correct name, priority badge, and Gmail/Outlook badge
- [ ] `connectorId` and `connectorInstanceId` set correctly (verify via API)

**Ingest:**
- [ ] First ingest: `newCount > 0`, `skippedCount: 0`
- [ ] Ingest log shows `status: success` with duration
- [ ] Getting started checklist item 2 gets ✅ checkmark on screen
- [ ] Stats card shows `emailCount > 0`

**Health & UI:**
- [ ] Health score computed — `GREEN` / `AMBER` / `RED` badge visible
- [ ] Health badge visible on project list card
- [ ] Connector type badge (`Gmail` or `Outlook`) visible on project card
- [ ] Clicking an email row opens the right-side slide panel
- [ ] Email body visible in slide panel

**Pause / Resume:**
- [ ] Pause shows "Paused" amber badge + blocks scheduler
- [ ] Resume returns to "active"

**Dedup:**
- [ ] Second ingest returns `newCount: 0, skippedCount: N`

---

### Common Issues

| Issue | Fix |
|-------|-----|
| OAuth popup blocked | Allow popups for `localhost:3001` in browser settings |
| `redirect_uri_mismatch` | Add `http://localhost:4001/v1/connectors/oauth2/callback/gmail` in Google Cloud Console |
| `Access blocked: This app is blocked` | Add `gruvesid@gmail.com` as a **Test user** in Google Cloud Console → OAuth consent screen |
| Connector dropdown empty in wizard | Go to Connectors first and connect Gmail — then come back |
| 0 emails after ingest | The Gmail search filter may be too restrictive — try leaving all filter fields blank, or use `is:inbox` |
| Ingest shows error in log | Check API logs (`pnpm dev` output in `apps/api/`) for the full error. Usually an expired OAuth token — reconnect the connector. |
| Outlook: `invalid_grant` | Token expired — delete connector and reconnect; Outlook tokens expire if unused for 90 days |
| Outlook: 0 emails | Set `config.folder = "Inbox"` exactly (case-sensitive); verify the Outlook account has emails in that folder |
| **Pulse page shows infinite loading spinner** | **Fixed (Session 5):** JWT is now cached in `sessionStorage`. Open DevTools → Application → Session Storage → confirm `gruveon_api_token` key exists. If missing, port 4001 is likely not running. |
| **"Too many requests" error in API logs** | **Fixed (Session 5):** Rate limit raised from 100 → 500 req/min globally. |

---

## Scenario 2: Live Signal Detection ✅

**Tier:** Signal Engine
**Features:** Rule-based extraction, all 10 built-in subtypes, sentiment scoring, velocity delta, competitor signals, custom rules integration, LLM fallback, signal filtering, re-extract endpoint
**Prerequisite:** Scenario 1 complete — project created and at least 1 email ingested
**Updated:** Session 6 — full screen-by-screen UI walkthrough added, backend verified

> **How to read this scenario**
> - 📧 **Send email** — compose and send to `gruvesid@gmail.com`
> - 🖥️ **On Screen** — what you see in the browser
> - 🖱️ **Action** — what to click / type
> - ✅ **Expected result** — what should happen
> - 🔍 **API verify** — optional curl to confirm

---

> **Backend verification summary (Session 6)**
>
> | Test | Result |
> |------|--------|
> | `GET /signals` — byType aggregates | ✅ 5 subtypes returned (appreciation:thank×13, escalation:blocked×1, escalation:delay×1, escalation:issue×8, escalation:urgent×6) |
> | `GET /signals` — recent list includes `confidence`, `raw_span`, `velocity_delta` | ✅ All fields present in each row |
> | `GET /signals?byType=escalation` — type filter | ✅ Only escalation subtypes in `byType`, only escalation rows in `recent` |
> | `GET /signals?recent=5` — limit | ✅ Returns at most N results |
> | `GET /signals/:signalId` — single signal detail | ✅ Returns nested `email` + `sentiment` objects |
> | `GET /signals/feedback-stats` — routing guard (`next()`) | ✅ Returns JSON `{total,correct,false_positive,missed,accuracy_pct}` — not captured by wildcard `:signalId` route |
> | Project stats flat fields | ✅ `escalationCount`, `riskCount`, `appreciationCount`, `avgSentiment` in `.stats` |

---

---

## PART D — Signal Engine Reference

---

### Complete Built-in Signal Rules Reference

> Source: `apps/api/src/services/pulse/signal-extractor.ts` — the exact regexes used.

| Signal Type | Subtype | Exact Keywords / Patterns | Confidence |
|-------------|---------|--------------------------|------------|
| `escalation` | `urgent` | urgent, asap, critical, immediate, **pressing** | 0.90 |
| `escalation` | `delay` | delayed, behind schedule, slipping, delay, late | 0.85 |
| `escalation` | `blocked` | blocked, dependency, waiting on, stuck, **impasse** | 0.90 |
| `escalation` | `issue` | issue, problem, concern, incident, **outage** | 0.85 |
| `escalation` | `missed_deadline` | missed deadline, overdue, deadline passed, failed to deliver | 0.90 |
| `appreciation` | `thank` | thank you, thanks, appreciate, grateful, thank | 0.95 |
| `appreciation` | `positive` | great job, excellent, well done, outstanding, **fantastic** | 0.90 |
| `risk` | `budget` | budget overrun, cost overrun, over budget, **budget concern** | 0.90 |
| `risk` | `change_request` | change request, scope change, scope creep, **additional scope** | 0.85 |
| `risk` | `resource` | resource shortage, **staffing**, understaffed, capacity issue | 0.85 |

> All patterns use word boundaries (`\b`) — "cancelling" does NOT match "cancel". "pressing" matches exactly `\bpressing\b`.

### Sentiment Scoring Reference

Sentiment is computed by counting positive and negative keywords in the full email body text:

| Label | Condition | Score range |
|-------|-----------|-------------|
| `positive` | score > 0.15 | 0.15 → 1.0 |
| `neutral` | −0.15 ≤ score ≤ 0.15 | ~0 |
| `negative` | score < −0.15 | −1.0 → −0.15 |

**Positive keywords:** great, excellent, thanks, thank, appreciate, success, happy, good, positive, resolve, fixed

**Negative keywords:** bad, failed, urgent, critical, blocked, delayed, issue, problem, concern, worried, unhappy, disappoint

---

## PART E — Send Test Emails

---

### Step 1 — Prepare and Send the 7 Test Emails

📧 Open your email client (e.g. Gmail web in a different browser tab) and send all 7 emails below **to** `gruvesid@gmail.com`. Use any sending address you like.

These 7 emails are designed to cover all 10 signal subtypes plus neutral (no-signal) and sentiment edge cases.

---

**Email A — Tests: `escalation:urgent` + `escalation:blocked`**

```
To:      gruvesid@gmail.com
Subject: URGENT: Project delivery blocked

This is a critical and pressing matter. We are blocked waiting on client
approval and the situation has reached an impasse. We must resolve this ASAP.
```

> **Why it triggers signals:**
> - `escalation:urgent` — keywords: "critical", "pressing", "ASAP"
> - `escalation:blocked` — keywords: "blocked", "impasse"
>
> **Expected sentiment:** negative (critical, blocked are negative keywords)

---

**Email B — Tests: `escalation:delay` + `escalation:missed_deadline`**

```
To:      gruvesid@gmail.com
Subject: Delivery is slipping

The project is delayed and behind schedule again. We missed the deadline
that was due last Friday. The milestone is now overdue and we failed to deliver.
```

> **Why it triggers signals:**
> - `escalation:delay` — keywords: "delayed", "behind schedule", "slipping"
> - `escalation:missed_deadline` — keywords: "missed the deadline", "overdue", "failed to deliver"
>
> **Expected sentiment:** negative (delayed, failed are negative keywords)

---

**Email C — Tests: `escalation:issue`**

```
To:      gruvesid@gmail.com
Subject: Production outage affecting client

There is an incident on the production system causing an outage. The client
has raised a concern and it is now a major problem we need to resolve.
```

> **Why it triggers signals:**
> - `escalation:issue` — keywords: "incident", "outage", "concern", "problem"
>
> **Expected sentiment:** negative (problem, concern are negative keywords)

---

**Email D — Tests: `risk:budget`**

```
To:      gruvesid@gmail.com
Subject: Budget discussion

We are experiencing a budget overrun and the project is now over budget.
There is also a budget concern raised by the finance team due to a cost overrun.
```

> **Why it triggers signals:**
> - `risk:budget` — keywords: "budget overrun", "over budget", "budget concern", "cost overrun"
>
> **Expected sentiment:** neutral to negative (concern is a negative keyword)

---

**Email E — Tests: `risk:change_request` + `risk:resource`**

```
To:      gruvesid@gmail.com
Subject: Scope and staffing update

There is a scope creep issue and a change request for additional scope.
The team is understaffed and there is a resource shortage causing capacity issues.
Staffing levels need to be reviewed urgently.
```

> **Why it triggers signals:**
> - `risk:change_request` — keywords: "scope creep", "change request", "additional scope"
> - `risk:resource` — keywords: "understaffed", "resource shortage", "staffing", "capacity issue"

---

**Email F — Tests: `appreciation:thank` + `appreciation:positive` + positive sentiment**

```
To:      gruvesid@gmail.com
Subject: Great work on the project!

Thank you for the outstanding work. The team has been fantastic and I really
appreciate the effort. Great job on the delivery — well done everyone! Excellent result.
I am grateful for your dedication.
```

> **Why it triggers signals:**
> - `appreciation:thank` — keywords: "Thank you", "appreciate", "grateful"
> - `appreciation:positive` — keywords: "outstanding", "fantastic", "Great job", "well done", "Excellent"
>
> **Expected sentiment:** positive (thank, appreciate, excellent, great — all positive keywords)

---

**Email G — Tests: Neutral text (negative test — should produce ZERO signals)**

```
To:      gruvesid@gmail.com
Subject: Weekly status update

The team completed the review session today. All tasks were documented.
The client was updated on progress. No major blockers reported this week.
```

> **Why NO signals:**
> This email intentionally contains none of the trigger keywords. It should result in 0 signals.
>
> **Expected sentiment:** neutral (no positive or negative keywords)

---

## PART F — Ingest & Extract via UI

---

### Step 2 — Ingest the New Emails

🖥️ **On Screen:** Navigate to your Pulse project detail page (`/pulse/projects/{id}`)

🖱️ **Action:** Click the **"Ingest emails"** button (blue primary button, RefreshCw icon, top-right action row)

⏱️ **Wait** for the ingest to complete (~5–15 seconds).

✅ **Expected after ingest:**
- "Last ingested: just now" timestamp updates in the header
- Getting started checklist item 2 stays ✅ (already ingested before)
- KPI stats: **Emails ingested** count increases by 7 (the new test emails)

🔍 **API verify:**
```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest \
  -d '{"sync": true}' | jq '{newCount}'
```
Expected: `{ "newCount": 7 }` (or however many test emails arrived)

---

### Step 3 — Re-extract Signals via UI Button (Button: ⚙ Re-extract signals — 2nd from right)

🖥️ **On Screen:** Same project detail page

🖱️ **Action:** Click the **"⚙ Re-extract signals"** button — the **2nd button from the right** in the action row (CPU/Zap icon, labeled "Re-extract signals"). Hover shows a tooltip explaining what it does.

> **Button order reminder:**
> ```
> [ CSV ] [ PDF ] [ ✨ Summary ] [ ⚡ Health ] [ ⏸ Pause ] [ ⊞ Dashboards ] [ ⚙ Re-extract signals ] [ 🔄 Ingest emails ]
>                                                                               ↑ click this (step 2)   ↑ you already did this (step 1)
> ```

⏱️ **Wait** for extraction to complete (~5–20 seconds depending on email count).

✅ **Expected on screen after extraction:**
- A green success banner appears at the top of the page:
  ```
  ✅  Extracted signals from 32 emails  (0 failed)       [×]
  ```
  (Or amber if some failed)
- Getting started checklist item 3 ("Extract signals") gets a ✅ checkmark
- The **"Recent signals"** card appears below the KPI grid — this was not visible before
- The **"Top risk keywords"** card appears with colored badges

If you prefer the API:
```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/reextract | jq
```
Expected: `{ "processed": 32, "failed": 0, "total": 32 }`

---

### Step 4 — Read the Recent Signals Card

🖥️ **On Screen:** Scroll down the project detail page. A new card has appeared:

**"Recent signals"** card header shows:
- ⚠️ amber "Recent signals" label (with AlertTriangle icon)
- Feedback accuracy stats (once you start rating signals): `N rated`, accuracy badge

**Signal list** (scrollable, max 280px height):

Each signal item in the list shows:
```
☐  [escalation: urgent]    URGENT: Project delivery blocked   (Sarah Li)
     "...This is a critical and pressing matter. We are blocked..."
```

**Badge color coding:**
| Signal type | Badge color |
|------------|-------------|
| `escalation:*` | 🔴 Red (destructive) |
| `risk:*` | ⚫ Outline (black border) |
| `appreciation:*` | ⚫ Secondary (gray) |

**What to verify in the list:**
- You should see signals from Emails A, B, C, D, E, F
- Email G (neutral status update) should NOT appear in the signal list (no keywords matched)
- Each item shows: badge label, email subject, sender name, and a 2-line snippet

---

### Step 5 — Click a Signal to Open the Email Slide Panel

🖱️ **Action:** Click on any signal item in the Recent Signals card

🖥️ **On Screen:** A **slide panel opens from the right** side of the screen.

The slide panel shows:
```
┌─────────────────────────────────────────────┐
│  URGENT: Project delivery blocked           │
│  Sarah Li · Mon, 16 Mar 2026 10:00 AM      │
│─────────────────────────────────────────────│
│  Signals detected:                          │
│  [escalation: urgent]  [escalation: blocked]│
│─────────────────────────────────────────────│
│  Sentiment: ● negative  (score: −0.30)      │
│  Velocity: +0.10 vs previous (improving)    │   ← only in threaded conversations
│─────────────────────────────────────────────│
│  Email body:                                │
│  This is a critical and pressing matter.    │
│  We are blocked waiting on client...        │
│  (full scrollable body text)                │
└─────────────────────────────────────────────┘
```

**Key elements to verify:**
| Element | What to check |
|---------|---------------|
| Signal badges | Correct type + subtype badges (e.g. `escalation: urgent`) |
| Sentiment dot | Red dot = negative, gray = neutral, green = positive |
| Sentiment score | Number between −1.0 and 1.0 |
| Velocity delta | Only visible for emails in the same thread as a prior email |
| Email body | Full untruncated body text |

Close the panel by clicking **×** or clicking outside.

---

### Step 6 — View Signals Breakdown by Type

🖥️ **On Screen:** Same project page. Scroll down to find the **"Top risk keywords"** card.

It shows colored badge pills like:
```
[escalation: urgent (3)]  [escalation: issue (8)]  [risk: budget (2)]
[appreciation: thank (13)]  ...
```

🔍 **API verify — all 10 subtypes breakdown:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals | jq '.byType'
```
Expected after sending the 7 test emails:
```json
[
  {"signal_type": "escalation", "subtype": "urgent",          "count": 1},
  {"signal_type": "escalation", "subtype": "blocked",         "count": 1},
  {"signal_type": "escalation", "subtype": "delay",           "count": 1},
  {"signal_type": "escalation", "subtype": "missed_deadline", "count": 1},
  {"signal_type": "escalation", "subtype": "issue",           "count": 1},
  {"signal_type": "risk",       "subtype": "budget",          "count": 1},
  {"signal_type": "risk",       "subtype": "change_request",  "count": 1},
  {"signal_type": "risk",       "subtype": "resource",        "count": 1},
  {"signal_type": "appreciation","subtype": "thank",          "count": 1},
  {"signal_type": "appreciation","subtype": "positive",       "count": 1}
]
```

🔍 **API verify — filter by type:**
```bash
# Only escalation signals (byType counts + recent rows both scoped)
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals?byType=escalation" \
  | jq '{byTypeCount: (.byType | length), recentCount: (.recent | length)}'

# Limit to last 5 signals
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals?recent=5" \
  | jq '.recent | length'
```

---

### Step 7 — Verify Individual Signal Detail via API

🔍 **API verify — single signal full detail:**
```bash
SIGNAL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals \
  | jq -r '.recent[0].id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/$SIGNAL_ID" | jq
```
Expected shape:
```json
{
  "id": "a3cbaf6d-...",
  "signal_type": "escalation",
  "subtype": "urgent",
  "confidence": 0.9,
  "snippet": "...This is a critical and pressing matter...",
  "raw_span": "critical",
  "feedback": null,
  "feedback_at": null,
  "created_at": "2026-03-16 10:00:00",
  "email": {
    "id": "...",
    "subject": "URGENT: Project delivery blocked",
    "sender_name": "...",
    "sender_email": "...",
    "received_at": "Mon, 16 Mar 2026 10:00:00 +0000"
  },
  "sentiment": {
    "score": -0.3,
    "label": "negative",
    "velocity_delta": null
  }
}
```

> **Field meanings:**
> - `confidence` — how certain the rule-based extractor is (0.85–0.95 for built-in rules)
> - `snippet` — 200-char window of text around the matched keyword
> - `raw_span` — the exact matched keyword (e.g. `"critical"`, `"ASAP"`)
> - `velocity_delta` — sentiment change vs. previous email in same thread (`null` if no thread)

> **Routing note (Session 6):** `GET /signals/feedback-stats` is protected by a routing guard. Even though `GET /signals/:signalId` is registered first, passing `feedback-stats` as the ID calls `return next()` so the correct handler responds.

---

### Step 8 — Verify KPI Stats Updated

🖥️ **On Screen:** KPI stats grid at the top of the project detail page now shows:
```
Emails ingested: 32  |  Escalations: 5  |  Risks: 3  |  Appreciation: 2  |  Avg sentiment: −0.05
```

Numbers in color:
- Escalations: amber-600
- Risks: red-600
- Appreciation: emerald-600

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  | jq '.stats | {emailCount, escalationCount, riskCount, appreciationCount, avgSentiment}'
```
Expected:
```json
{
  "emailCount": 32,
  "escalationCount": 5,
  "riskCount": 3,
  "appreciationCount": 2,
  "avgSentiment": -0.05
}
```

---

### Step 9 — Compute Health Score with Signals Present

🖱️ **Action:** Click **"Compute Health"** button (Activity icon) in the top action row.

🖥️ **On Screen:** The **Account health** card updates:

With 5 escalations in the window (threshold was Amber: 3, Red: 5):
```
Account health
RED  (score: 0%)
● (pulsing red indicator)
Computed: just now

Factor breakdown:
  Escalation factor: 0.0
  Sentiment factor: 0.5
  Delay factor: 1.0
```

> **Tip:** If you set Amber at 1, Red at 2 during project creation, even 1 test email triggers health changes.

✅ **Expected:** Health turns AMBER or RED (because you have escalation signals).

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health \
  | jq '{score:.score, numeric:.history[-1].score_numeric}'
```

---

### Step 10 — View Trends Chart

🖥️ **On Screen:** Scroll down further. The **Trends (30 days)** card appears with two tabs.

**Tab 1 — Signals by type (default):**

A **stacked bar chart** shows:
- X-axis: dates (last 30 days)
- Y-axis: signal count
- Stacked bars per day:
  - 🔴 Red layer = escalation signals
  - 🟡 Amber layer = risk signals
  - 🟢 Green layer = appreciation signals

Today's bar should show height > 0 (your 7 test emails were processed today).

**Tab 2 — Sentiment:**

Click the **"Sentiment"** tab button (top-right of the card).

An **area chart** appears:
- X-axis: dates
- Y-axis: −1.0 to 1.0
- A dashed reference line at y=0
- The area fills in for days with data

Today should show a negative-ish value (~−0.05) because several test emails contained negative keywords.

🔍 **API verify:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/sentiment-trend?days=30" \
  | jq '.[0:3]'
```
Expected: array of `{ date, avg_score, label }` entries

---

### Step 11 — Verify Sentiment Directly per Email

🔍 **API verify — check Email F (appreciation email) sentiment:**
```bash
EMAIL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?q=fantastic&limit=1" \
  | jq -r '.emails[0].id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID" \
  | jq '{subject, sentiment}'
```
Expected for Email F (full of thank/appreciate/excellent/outstanding):
```json
{
  "subject": "Great work on the project!",
  "sentiment": { "score": 0.4, "label": "positive", "velocity_delta": null }
}
```

🔍 **API verify — Email A (urgent/blocked) should be negative:**
```bash
EMAIL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?q=URGENT&limit=1" \
  | jq -r '.emails[0].id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID" \
  | jq '.sentiment'
```
Expected: `{ "score": -0.30, "label": "negative" }`

🔍 **API verify — Email G (neutral) should have no signals and neutral sentiment:**
```bash
EMAIL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?q=weekly+status&limit=1" \
  | jq -r '.emails[0].id')

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID" \
  | jq '{subject, signalCount: (.signals | length), sentiment}'
```
Expected: `signalCount: 0`, `sentiment.label: "neutral"`

---

### Step 12 — Configure and Test Competitor Signals

🖥️ **On Screen:** Project detail page → scroll to the **Account overview** card → click **"Edit"** (Pencil icon)

🖱️ **Action:** Find the **"Competitor names to watch"** field (⚠️ amber AlertCircle icon). Enter:
```
Accenture, Deloitte, ServiceNow
```

Click **"Save"**

✅ **Expected:** Account overview card now shows: `Competitor names: Accenture, Deloitte, ServiceNow`

🔍 **API verify the config was saved:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  | jq '.config.competitor_names'
```
Expected: `["Accenture", "Deloitte", "ServiceNow"]`

📧 **Send a competitor test email:**
```
To:      gruvesid@gmail.com
Subject: Vendor evaluation update

The client is comparing us to Accenture and Deloitte for the next phase.
They also mentioned ServiceNow as an alternative platform. We need to differentiate.
```

🖱️ **Action:** Ingest → then Re-extract signals

🔍 **API verify — competitor signals appear:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals \
  | jq '[.recent[] | select(.subtype == "competitor_mention") | {subtype, raw_span, snippet}]'
```
Expected: 3 entries — `raw_span: "Accenture"`, `raw_span: "Deloitte"`, `raw_span: "ServiceNow"`, all with `signal_type: "risk"`

---

### Step 13 — Test AI Service Signal Extraction Directly

The Python AI service (`localhost:8001`) handles signal extraction independently. You can test it directly:

🔍 **Rule-based extraction (no LLM):**
```bash
curl -s -X POST http://localhost:8001/pulse/extract-signals \
  -H "Content-Type: application/json" \
  -d '{
    "text": "This is critical and we are blocked. Budget overrun is now a concern.",
    "use_llm": false
  }' | jq '[.signals[] | {signal_type, subtype, confidence}]'
```
Expected: `escalation:urgent` (critical) + `escalation:blocked` (blocked) + `risk:budget` (budget overrun, concern)

🔍 **LLM fallback (vague text without exact keywords):**
```bash
curl -s -X POST http://localhost:8001/pulse/extract-signals \
  -H "Content-Type: application/json" \
  -d '{
    "text": "The client seems worried about the timeline. They hinted at reconsidering the engagement if we miss another milestone.",
    "use_llm": true
  }' | jq '.signals'
```
Expected: AI returns `risk` or `escalation` signals — even though no exact keyword matches exist in the text.

---

### Step 14 — Test AI Service Sentiment Analysis Directly

🔍 **Positive text:**
```bash
curl -s -X POST http://localhost:8001/pulse/sentiment \
  -H "Content-Type: application/json" \
  -d '{"text": "Thank you for the outstanding work. Great job! Excellent delivery. I appreciate the effort."}' \
  | jq '{score:.score, label:.label}'
```
Expected: `{ "score": > 0.15, "label": "positive" }`

🔍 **Negative text:**
```bash
curl -s -X POST http://localhost:8001/pulse/sentiment \
  -H "Content-Type: application/json" \
  -d '{"text": "The project is blocked and delayed. Critical issue with the urgent problem we face."}' \
  | jq '{score:.score, label:.label}'
```
Expected: `{ "score": < -0.15, "label": "negative" }`

🔍 **Neutral text:**
```bash
curl -s -X POST http://localhost:8001/pulse/sentiment \
  -H "Content-Type: application/json" \
  -d '{"text": "The team completed the review session today. All tasks were documented."}' \
  | jq '{score:.score, label:.label}'
```
Expected: `{ "score": ~0, "label": "neutral" }`

---

### Step 15 — Negative Test: Verify No False Positives

🔍 **Neutral text should produce 0 signals:**
```bash
curl -s -X POST http://localhost:8001/pulse/extract-signals \
  -H "Content-Type: application/json" \
  -d '{
    "text": "The team completed the review session today. All tasks were documented. No blockers.",
    "use_llm": false
  }' | jq '.signals | length'
```
Expected: `0`

🔍 **Word boundary check — "cancelling" must NOT match "cancel":**
```bash
curl -s -X POST http://localhost:8001/pulse/extract-signals \
  -H "Content-Type: application/json" \
  -d '{
    "text": "The client is cancelling the meeting but not the project.",
    "use_llm": false
  }' | jq '.signals'
```
Expected: `[]` — "cancelling" uses a `\b` word boundary so it does not match any built-in rule for "cancel". This is correct behaviour.

---

### Step 16 — Verify feedback-stats Endpoint (Routing Guard)

🔍 **Confirm the reserved path is not swallowed by the wildcard `:signalId` route:**
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/feedback-stats"
```
Expected JSON response (not a 404):
```json
{
  "total": 0,
  "correct": 0,
  "false_positive": 0,
  "missed": 0,
  "accuracy_pct": null,
  "stats": {}
}
```

---

### ✅ Scenario 2 Complete When:

**Signal Extraction**
- [x] `byType` aggregation works — returns count per `signal_type/subtype` *(verified Session 6)*
- [x] `?byType=escalation` filter — `byType` and `recent` both scoped to escalation only *(verified Session 6)*
- [x] `?recent=N` limit — returns at most N results *(verified Session 6)*
- [ ] All 10 subtypes visible after sending 7 test emails
- [ ] `reextract` returns `{ processed: N, failed: 0 }`

**Signal Detail**
- [x] `GET /signals/:signalId` returns nested `email` + `sentiment` objects *(verified Session 6)*
- [x] Signal rows include `confidence`, `raw_span`, `velocity_delta` *(verified Session 6)*
- [x] `GET /signals/feedback-stats` returns JSON — not swallowed by wildcard route *(verified Session 6)*
- [ ] Signal badges visible in the email slide panel (UI)
- [ ] Slide panel shows `confidence`, `snippet`, `raw_span` text

**Sentiment & Velocity**
- [ ] Email F (appreciation) → `sentiment.label: "positive"`, score > 0.15
- [ ] Email A (urgent/blocked) → `sentiment.label: "negative"`, score < −0.15
- [ ] Email G (neutral status) → `sentiment.label: "neutral"`, 0 signals
- [ ] Thread emails show `velocity_delta` (non-null when prior email in thread exists)

**Trends & UI**
- [ ] Trends card → Signals by type bar chart shows today's data
- [ ] Trends card → Sentiment tab shows area chart for today
- [ ] Getting started checklist item 3 shows ✅ after re-extract

**Stats**
- [x] Project stats include `escalationCount`, `riskCount`, `appreciationCount`, `avgSentiment` as flat fields *(verified Session 6)*
- [ ] KPI stats grid in UI shows non-zero escalation + risk + appreciation counts
- [ ] Health score turns AMBER or RED after extracting escalation signals

**AI Service (direct)**
- [ ] `/pulse/extract-signals?use_llm=false` returns rule-based signals
- [ ] `/pulse/extract-signals?use_llm=true` returns LLM-inferred signals for vague text
- [ ] `/pulse/sentiment` returns correct label + score for positive/negative/neutral

**Competitor Signals**
- [ ] Competitor names saved in project config
- [ ] `competitor_mention` risk signals detected after ingesting vendor email

**Negative / Edge Cases**
- [ ] Email G (no keywords) → 0 signals
- [ ] "cancelling" does NOT trigger any signal (word boundary working)

---

## Scenario 3: Health Score KPI Dashboard

**Tier:** Dashboard Builder
**Features:** Dashboard creation, KPI Tile component, AI prompt, auto-refresh
**Status:** ✅ Implemented (2026-03-18)

> **Architecture note:** Dashboard components now run directly via the Node.js API using the user's LLM Connector configuration (OpenAI/Anthropic key stored in DB). The Python AI service is no longer required for this feature.

### Prerequisites
- LLM configured in **LLM Connector** (Settings → LLM Connector → add API key)
- At least 1 email ingested + signals extracted + health score computed

### Step 1 — Create Dashboard
1. Project detail → **Dashboards** tab → **New Dashboard** → name: `Project Health KPIs`
2. Note the `DASH_ID` from the URL or API response

```bash
# Via API
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards \
  -d '{"name": "Project Health KPIs"}' | jq '{id:.dashboard.id}'
```

### Step 2 — Add KPI: Current Health Status
```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID/components \
  -d '{
    "type": "kpi",
    "title": "Health Status",
    "prompt": "What is the current health status of this project? Return the health score label (Green, Amber, or Red) as the value.",
    "x": 0, "y": 0, "w": 4, "h": 2
  }' | jq '.component.id'
```
- UI: Dashboards → click component → **Run**
- Expected response: `{"type":"kpi","data":{"value":"GREEN","label":"Health Status","unit":null,"trend":"up"}}`

### Step 3 — Add KPI: Total Escalations (email count)
```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID/components \
  -d '{
    "type": "kpi",
    "title": "Escalation Emails",
    "prompt": "How many escalation emails have been detected? Return the count of distinct emails with escalation signals as a number.",
    "x": 4, "y": 0, "w": 4, "h": 2
  }' | jq '.component.id'
```
- Expected: `{"value": 1, "label": "Escalation Emails", "trend": "down"}`

### Step 4 — Add KPI: Average Sentiment
```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID/components \
  -d '{
    "type": "kpi",
    "title": "Avg Sentiment",
    "prompt": "What is the average sentiment score across all emails? Return a decimal score between -1 and 1.",
    "x": 8, "y": 0, "w": 4, "h": 2
  }' | jq '.component.id'
```
- Expected: `{"value": 0.05, "label": "Avg Sentiment", "unit": "score", "trend": "neutral"}`

### Step 5 — Run All & Verify
```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID/run-all \
  | jq '{ran:.ran, total:.total}'
```
- Expected: `{"ran": 3, "total": 3}`
- If `ran < total` some components failed — check API logs for LLM error details

### Step 6 — Fetch Results to Verify
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID \
  | jq '.components[] | {title:.title, result:.last_result}'
```

### What the LLM Receives (Context)
The LLM is given structured project data automatically:
```
Project: Kia Automotive
Total emails ingested: 2
Signal counts: {"escalation": 4, "appreciation": 2}
Current health: green (score: 97/100)
Health factors: {"escalation": 0.2, "sentiment": 0.05, ...}
Average sentiment: 0.05 (neutral)
Recent escalation signals: - critical delivery delay...
```

### Supported Component Types
| Type | LLM Output Format | Use Case |
|------|------------------|----------|
| `kpi` | `{value, label, unit, trend}` | Single number/status |
| `text` | `{content}` | Paragraphs of analysis |
| `table` | `{columns, rows}` | Signal breakdown, risk register |
| `chart` | `{chart_type, labels, datasets}` | Trends, distributions |

---

## Scenario 4: Client Satisfaction Insight

**Tier:** Dashboard Builder
**Features:** Insight Text component, AI-written analysis

### Step 1 — Add Insight: Client Satisfaction
- **Prompt:** `Based on all emails, signals, and sentiment data, what is the overall client satisfaction level? Describe whether the client seems happy, concerned, or at risk. Include specific signal evidence. Write 2-3 paragraphs.`
- Width: 12, Height: 4 → Save → Run

### Step 2 — Add Insight: Project Phase Assessment
- **Prompt:** `Based on escalation count, sentiment trend, and health score: Is this project GREEN (healthy), AMBER (caution), or RED (at risk)? Explain what factors are driving this and what should be done to move toward GREEN.`

### Step 3 — Add Insight: Recommendations
- **Prompt:** `Given current escalation signals, sentiment trends, and risk factors: what are the top 3 specific actions the PM should take right now to improve client satisfaction and move toward project success?`

---

## Scenario 5: Project Risk Report Table

**Tier:** Dashboard Builder
**Features:** Table component, structured AI output

### Step 1 — Signal Breakdown Table
- **Prompt:** `List all signal types detected with counts. Columns: Signal Type, Subtype, Count, Severity (High/Medium/Low).`
- Run → Expected: HTML table with one row per signal type

### Step 2 — Risk Register Table
- **Prompt:** `Create a risk register from escalation and risk signals. Columns: Risk Description, Signal Type, Evidence (quote from snippet), Recommended Action, Priority (1-5).`
- Width: 12, Height: 5 → Run

---

## Scenario 6: Sentiment Trend Chart

**Tier:** Dashboard Builder
**Features:** Chart component, bar/line/area chart

### Step 1 — Sentiment Over Time (Line)
- **Prompt:** `Show a line chart of average sentiment score over time. X-axis: dates. Y-axis: sentiment score (-1 to 1).`
- Chart type: Line → Run

### Step 2 — Signal Distribution (Bar)
- **Prompt:** `Show a bar chart comparing escalation, risk, and appreciation signal counts. Use signal types as labels.`
- Chart type: Bar → Run → Expected: 3-bar chart

### Step 3 — Health Score Trend (Area)
- **Prompt:** `Show health score numeric trend over time as an area chart. Values 0-100. Include reference lines at 50 (amber) and 80 (green threshold).`
- Chart type: Area → Run

---

## Scenario 7: RED Alert & Notification Configuration ✅

**Tier:** Alerts
**Features:** Health thresholds, email alerts, Slack webhook, Teams webhook, GREEN→RED transition detection, alert email template
**Prerequisite:** Scenarios 1–2 complete (emails ingested, signals extracted)
**Test Account:** `siddhrajsinh.atodaria@gruve.ai` / `gruvesid@gmail.com`
**Verified:** 2026-03-20 — GREEN → RED transition confirmed, alert email fired

> **How alert triggering works**
> The system computes health every time you click "Save & Recompute" or the background worker runs (every 4 hours after ingest).
> An alert email fires **only on a transition** — GREEN→RED or GREEN→AMBER — not on every recompute.
> This prevents spam when the project is already RED.

---

### Alert Trigger Matrix

| Transition | Email | Slack | Teams |
|---|---|---|---|
| Any → RED | ✅ Fires | ✅ Fires | ✅ Fires |
| GREEN → AMBER | ✅ Fires | ❌ | ❌ |
| AMBER → RED | ✅ Fires | ✅ Fires | ✅ Fires |
| RED → GREEN | ❌ | ❌ | ❌ |
| RED → RED (no change) | ❌ | ❌ | ❌ |

---

### PRE-REQUISITE — Get Token & Project ID

```bash
# 1. Get API token
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo "Token: ${TOKEN:0:40}..."

# 2. List projects and grab the first one
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
for p in d.get('projects', []):
    print(p['id'], '|', p['name'])
"

# 3. Set your project ID
PROJECT_ID="paste-your-project-id-here"
```

---

### Step 1 — UI: Open Health Settings

🖥️ **On Screen:** Pulse → click your project → scroll to the **Settings** tab (or look for "Health & Alerts" card on the detail page)

🖱️ **Action:**
1. Click the project card in the Pulse list
2. On the project detail page, scroll down past the signal cards to **"Health & Alert Settings"**
3. You will see:
   - **Window (days)** — default 7
   - **Amber threshold** — default 3 escalations
   - **Red threshold** — default 5 escalations
   - **Alert emails** — comma-separated emails
   - **Slack webhook URL**
   - **Teams webhook URL**

✅ **Expected:** Form is pre-filled with current config values

---

### Step 2 — UI: Set Low Thresholds to Force RED

🖱️ **Action:** Change the values to:

| Field | Value |
|---|---|
| Window | `7` days |
| Amber threshold | `1` escalation |
| Red threshold | `2` escalations |
| Alert emails | `siddhrajsinh.atodaria@gruve.ai` |
| Slack webhook | *(leave blank or add your URL)* |

🖱️ **Action:** Click **"Save & Recompute Health"**

✅ **Expected:**
- Toast: `"Health settings saved and score recomputed"`
- Health badge on the project card changes to 🔴 **RED**
- Score numeric shown (e.g. `38.9/100`)

🔍 **API verify — same as clicking Save:**
```bash
# Step A: Set config
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  -d '{
    "config": {
      "health_window_days": 7,
      "escalation_amber_threshold": 1,
      "escalation_red_threshold": 2,
      "alert_emails": "siddhrajsinh.atodaria@gruve.ai"
    }
  }' | python3 -c "import sys,json; d=json.load(sys.stdin); print('Saved:', d.get('config',{}).get('escalation_red_threshold','?'), 'red threshold')"

# Step B: Recompute health
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health/recompute \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
h = d.get('health', d)
print('Score:', h.get('score'))
print('Numeric:', round(h.get('scoreNumeric', 0), 1))
print('Factors:', json.dumps(h.get('factors', {}), indent=2))
"
```
✅ **Expected output:**
```
Score: red
Numeric: 38.9
Factors: {
  "escalation": 1,
  "sentiment": -0.14,
  "delay": 0.67,
  "budgetRisk": 0,
  "appreciation": 1
}
```

---

### Step 3 — Trigger GREEN → RED Transition (fires alert email)

> The email only fires on a **transition**. If the project is already RED, recomputing again won't resend.
> To test the email, you must first force GREEN, then go back to RED.

```bash
# A: Force GREEN — set very high thresholds
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  -d '{"config":{"health_window_days":7,"escalation_amber_threshold":100,"escalation_red_threshold":200,"alert_emails":"siddhrajsinh.atodaria@gruve.ai"}}' \
  | python3 -c "import sys,json; print('Thresholds set high')"

# B: Recompute → should be GREEN
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health/recompute \
  | python3 -c "import sys,json; d=json.load(sys.stdin); h=d.get('health',d); print('Score now:', h.get('score'))"
# Expected: Score now: green

# C: Set low thresholds again — this will trigger RED alert on next recompute
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  -d '{"config":{"health_window_days":7,"escalation_amber_threshold":1,"escalation_red_threshold":2,"alert_emails":"siddhrajsinh.atodaria@gruve.ai"}}' \
  | python3 -c "import sys,json; print('Low thresholds set')"

# D: Recompute → goes RED → alert email fires immediately
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health/recompute \
  | python3 -c "import sys,json; d=json.load(sys.stdin); h=d.get('health',d); print('Score now:', h.get('score'), '— alert email fired!')"
# Expected: Score now: red — alert email fired!
```

✅ **Expected:** API console (`apps/api`) shows:
```
[pulse/health-worker] Sending RED alert email to siddhrajsinh.atodaria@gruve.ai
[notification] Email sent to siddhrajsinh.atodaria@gruve.ai: 🔴 Pulse Alert: "xxx" health is now RED
```

---

### Step 4 — Verify Alert Email in Inbox

🖥️ **On Screen:** Open `siddhrajsinh.atodaria@gruve.ai` Gmail inbox

✅ **Expected email:**
- **From:** `Gruveon Notification <gruvesid@gmail.com>`
- **Subject:** `🔴 Pulse Alert: "xxx" health is now RED`
- **Email body contains:**
  - Gruveon header (dark background, lime "Pulse" label)
  - Red alert banner: `🔴 Health Alert — Project health has dropped to RED — At Risk`
  - Project name as heading
  - Previous score → new score text
  - `"Immediate attention may be required..."` message
  - **"View Project →"** button (links to `http://localhost:3001/pulse/projects/PROJECT_ID`)
  - Footer: `Gruveon Pulse — AI-powered email relationship health monitoring`

---

### Step 5 — (Optional) Configure Slack Webhook

**Get a Slack webhook:**
1. Go to https://api.slack.com/apps → Create New App → From scratch
2. App Name: `Gruveon Pulse Alerts`, pick your workspace
3. Left sidebar → **Incoming Webhooks** → toggle ON
4. Click **Add New Webhook to Workspace** → select a channel → Allow
5. Copy the webhook URL: `https://hooks.slack.com/services/T.../B.../...`

**Save to project:**
```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  -d '{"config":{"slack_webhook_url":"https://hooks.slack.com/services/YOUR/WEBHOOK/URL"}}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('Slack URL saved:', d.get('config',{}).get('slack_webhook_url','?'))"
```

**Test Slack by triggering GREEN → RED again** (repeat Step 3).

✅ **Expected Slack message in your channel:**
```
🔴 Pulse Health Alert
Project: xxx  |  Previous: green → Now: RED
View → http://localhost:3001/pulse/projects/PROJECT_ID
```

---

### Step 6 — Check Health History

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
latest = d.get('latest', {})
print('Latest:', latest.get('score'), '|', round(latest.get('scoreNumeric',0),1), '| at', latest.get('computedAt','')[:16])
print()
print('History (last 5):')
for h in d.get('history', [])[-5:]:
    print(' ', h['computed_at'][:16], '|', h['score'].upper(), '|', round(h['score_numeric'],1))
"
```

✅ **Expected output shows the GREEN → RED transition:**
```
Latest: red | 38.9 | at 2026-03-20 10:36

History (last 5):
  2026-03-20 10:36 | RED | 38.9      ← alert fired here
  2026-03-20 10:35 | GREEN | 97.1    ← forced green
  2026-03-20 05:08 | RED | 38.9
  2026-03-20 00:47 | RED | 38.9
```

---

### Step 7 — Restore Realistic Thresholds

After testing, restore sensible thresholds so the project monitors correctly:

```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  -d '{
    "config": {
      "health_window_days": 7,
      "escalation_amber_threshold": 3,
      "escalation_red_threshold": 5,
      "alert_emails": "siddhrajsinh.atodaria@gruve.ai"
    }
  }' | python3 -c "import sys,json; print('Thresholds restored to defaults (amber=3, red=5)')"

curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health/recompute \
  | python3 -c "import sys,json; d=json.load(sys.stdin); h=d.get('health',d); print('Score:', h.get('score'), '|', round(h.get('scoreNumeric',0),1))"
```

---

### Full Config Reference

| Config Key | Type | Default | Description |
|---|---|---|---|
| `health_window_days` | int | `7` | Days to look back for signals |
| `escalation_amber_threshold` | int | `3` | Escalation emails before AMBER |
| `escalation_red_threshold` | int | `5` | Escalation emails before RED |
| `alert_emails` | string | *(owner email)* | Comma-separated extra alert recipients |
| `slack_webhook_url` | string | — | Slack Incoming Webhook URL (must start `https://`) |
| `teams_webhook_url` | string | — | MS Teams Incoming Webhook URL |
| `orbit_workflow_ids` | string | — | Comma-separated Orbit workflow IDs to trigger on RED |

---

## Scenario 8: Custom Signal Rules

**Tier:** Rules Engine
**Status:** ✅ Fully implemented (backend + frontend)
**Features:** Custom keywords, regex triggers, per-project signal extension, toggle on/off
**Prerequisite:** Scenarios 1-2 complete

### How it works
Each project can have custom rules that extend the built-in 10-rule signal detector.
When an email is processed, the signal worker:
1. Loads all **active** custom rules for the project from `pulse_custom_rules`
2. For each rule, checks if any **keyword** appears in the email body/subject (case-insensitive)
3. If a **regex** is also set, runs it as an additional match on the full text
4. If any match is found, inserts a signal with `signal_type`, `subtype = rule name`, and the configured `confidence`

Custom rules fire **in addition to** the LLM-based extraction — they are fast, deterministic, and never hallucinate.

---

### Testing via the UI (recommended)

1. Open your project → **Settings tab** → scroll to **"Custom Signal Rules"** section
2. Click **"Add Rule"**
3. Fill in:
   - **Name**: `Client unhappy`
   - **Signal type**: `escalation`
   - **Keywords**: `unhappy, disappointed, not satisfied, very frustrated`
   - **Confidence**: `0.85`
4. Save → rule appears in the list with a green active toggle
5. Add a second rule (regex):
   - **Name**: `Contract risk`
   - **Signal type**: `risk`
   - **Keywords**: `terminate, cancel, end contract`
   - **Regex**: `(terminat|cancel).{0,30}(contract|agreement|engagement)`
   - **Confidence**: `0.90`
6. Send a test email to your monitored inbox:
   ```
   Subject: Feedback on project
   Body: The client is very unhappy with the recent deliverable.
   They mentioned they might want to terminate the contract if things don't improve.
   ```
7. On the Pulse home page, click the **refresh button** on the project card (runs full sync: emails → signals → health)
8. Open the project → **Signals tab** → confirm two new signals appear:
   - `escalation` · subtype `Client unhappy` · confidence 0.85
   - `risk` · subtype `Contract risk` · confidence 0.90
9. Toggle a rule **off** using the switch in the rules list, then re-run the sync → that rule's signal should no longer appear on new emails
10. Toggle the rule back **on**

---

### Testing via curl

```bash
export TOKEN="your-jwt-token"
export PROJECT_ID="your-project-uuid"
```

### Step 1 — Add Keyword Rule
```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules \
  -d '{
    "name": "Client unhappy",
    "signal_type": "escalation",
    "keywords": ["unhappy", "disappointed", "not satisfied", "very frustrated"],
    "confidence": 0.85
  }' | jq '{id, name, active, signal_type}'
```
**Expected:** `{ "id": "...", "name": "Client unhappy", "active": true, "signal_type": "escalation" }`

### Step 2 — Add Regex Rule
```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules \
  -d '{
    "name": "Contract risk",
    "signal_type": "risk",
    "keywords": ["terminate", "cancel", "end contract"],
    "regex": "(terminat|cancel).{0,30}(contract|agreement|engagement)",
    "confidence": 0.9
  }' | jq '{id, name, signal_type}'
```

### Step 3 — List Rules
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules \
  | jq '.rules[] | {id, name, signal_type, active, confidence}'
```

### Step 4 — Send Test Email & Re-extract Signals
```bash
# After sending the test email and ingesting, force re-extraction on all emails:
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/reextract?force=true \
  | jq '{processed, failed, message}'
```
> **Note:** Use `?force=true` to wipe and re-run all signals (including already-processed emails). Without it, only new unprocessed emails are scanned.

### Step 5 — Verify Signals
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals" \
  | jq '.recent[] | select(.subtype == "Client unhappy" or .subtype == "Contract risk") | {type: .signal_type, subtype, confidence}'
```
**Expected:** Two entries — one escalation, one risk — both from your custom rules.

### Step 6 — Toggle Rule Off/On
```bash
RULE_ID="rule-id-from-step-1"

# Disable
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules/$RULE_ID \
  -d '{"active": false}' | jq '{id, name, active}'
# Expected: active: false

# Re-enable
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules/$RULE_ID \
  -d '{"active": true}' | jq '{id, name, active}'
# Expected: active: true
```

### Step 7 — Delete a Rule
```bash
curl -s -X DELETE -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules/$RULE_ID \
  | jq '.success'
# Expected: true
```

---

### Rule Schema Reference

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | ✅ | Display name, also used as signal `subtype` |
| `signal_type` | string | — | `escalation`, `risk`, or `appreciation` (default: `escalation`) |
| `keywords` | string[] | — | Case-insensitive words/phrases; any match triggers the rule |
| `regex` | string | — | Additional regex pattern (max 300 chars, no catastrophic backtracking) |
| `confidence` | float | — | Signal confidence score 0–1 (default: 0.8) |
| `active` | boolean | — | Toggle without deleting (default: `true`) |

> At least one of `keywords` or `regex` should be provided for the rule to match anything.

---

## Scenario 9: Compare Multiple Projects

**Tier:** Comparative Analysis
**Features:** `/pulse/compare` page, multi-project health comparison, signal breakdown bars

### Step 1 — Create a Second Project
```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects \
  -d "{\"name\": \"Client B Monitor\", \"connectorId\": \"gmail\", \"connectorInstanceId\": \"$CONN_ID\", \"monitoringEmail\": \"gruvesid@gmail.com\"}" | jq '{id, name}'
```

### Step 2 — Open Compare Page
1. UI → Pulse list → click **Compare** button (top right)
2. Both projects appear as selector chips
3. Verify summary table shows: health badge, score %, email count, escalations, risks, appreciation, avg sentiment

### Step 3 — Health Trend Chart
- Multi-line chart with one line per project
- Each project has a unique color
- Hover tooltip shows exact score per point

### Step 4 — Signal Breakdown Bars
- Stacked bars: amber = escalations, red = risks, green = appreciation
- Instantly compare which project has more risk

### Step 5 — API: Bulk Health Fetch for Compare
```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/command-center" | jq '{red:.red, amber:.amber, green:.green, projects:(.projects | length)}'
```

---

## Scenario 10: Full Executive Intelligence Dashboard (Master Demo) ✅

**Tier:** Master Demo
**Features:** One-click template → 10 components auto-created (KPI ×3 + Insight ×2 + Chart + Table + Divider ×3) → run-all → live AI dashboard
**What was implemented:** `POST /v1/pulse/projects/:id/dashboards/from-template` backend endpoint + "Use Template" button in the Dashboards list UI

### Layout

```
┌──────────────────────────────────────────────────────────────────┐
│ [Health: RED]     [Escalations: 18]    [Sentiment: -0.05 ↓]      │
├──────────────────────────────────────────────────────────────────┤
│                  Today's Project Intelligence                      │
│          (3-paragraph AI morning briefing, full width)            │
├──────────────────────────────────────────────────────────────────┤
│  Sentiment Trend (Last 30 Days)        │  Active Risk Register    │
│  (line chart, w=6)                     │  (table top-10, w=6)     │
├──────────────────────────────────────────────────────────────────┤
│                Path to GREEN (3 specific action items, full width) │
└──────────────────────────────────────────────────────────────────┘
```

### Step 1 — UI: Create via Template

1. Navigate to `/pulse/projects/<id>/dashboards`
2. Click **"Use Template"** (sparkle icon button, top-right)
3. In the dialog, click **"Executive Intelligence Dashboard"** card → **Create Dashboard**
4. Browser redirects straight to the new dashboard (all 10 components visible, no data yet)

### Step 2 — API: Create via Template

```bash
# Get token
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

PROJECT_ID="your-project-uuid-here"

# Create the Executive Intelligence Dashboard from template
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"template":"executive"}' \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/from-template" \
  | python3 -c "
import sys, json; d = json.load(sys.stdin)
print('Dashboard ID:', d['dashboard']['id'])
print('Name:', d['dashboard']['name'])
print('Components:', d['componentCount'])
for c in d['components']: print(f'  [{c[\"type\"]:8}] {c.get(\"title\") or \"(divider)\"}')
"
```

Expected output:
```
Dashboard ID: <uuid>
Name: Executive Intelligence Dashboard
Components: 10
  [kpi     ] Overall Health
  [kpi     ] Open Escalations
  [kpi     ] Client Sentiment
  [divider ] (divider)
  [text    ] Today's Project Intelligence
  [divider ] (divider)
  [chart   ] Sentiment Trend (Last 30 Days)
  [table   ] Active Risk Register
  [divider ] (divider)
  [text    ] Path to GREEN
```

### Step 3 — Run All Components

```bash
DASH_ID="<dashboard-id-from-step-2>"

curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID/run-all" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('Ran:', d.get('ran'), 'components')"
```

Expected: `Ran: 7 components` (3 dividers are skipped automatically)

### Step 4 — Verify Results in UI

1. Open `/pulse/projects/<id>/dashboards/<dashId>` in browser
2. Verify all tiles have populated:
   - **Overall Health** KPI shows GREEN / AMBER / RED
   - **Open Escalations** KPI shows a count
   - **Client Sentiment** KPI shows −1.0 to 1.0 with trend arrow
   - **Today's Project Intelligence** shows 3-paragraph briefing
   - **Sentiment Trend** shows a line chart with dates on X-axis
   - **Active Risk Register** shows table with Type / Subtype / Evidence / Urgency columns
   - **Path to GREEN** shows 3 numbered action items

### ✅ Scenario 10 Complete When:
- [x] `POST /v1/pulse/projects/:id/dashboards/from-template` returns 201 with 10 components
- [x] "Use Template" button appears on dashboard list page (top-right + empty state)
- [x] Clicking template card creates dashboard and redirects to it
- [x] `run-all` runs 7 components (skips 3 dividers), returns `{ran: 7}`
- [x] All 7 AI components render with real data in the UI

---

## Scenario 11: Email Pagination, Search & Drill-Down ✅

**Tier:** Email UX
**Features:** Paginated email list with `hasMore`, server-side full-text search (subject/sender/body), `body_preview` in list, email detail slide panel with signals + sentiment + thread, NaN safety
**What was implemented (Session 9):**
- `hasMore` field added to email list API response
- `body_preview` (first 200 chars) added to list response
- Server-side search via `?q=` (subject + sender + body_plain) — replaces client-side filter
- Frontend: debounced server-side search, loading spinner, empty-state message, body preview in list rows
- "Load more" works with active search query

### Setup

```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
PROJECT_ID="your-project-uuid-here"
```

### Step 1 — Paginated Email List

```bash
# Page 1 — first 20 emails
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=20&offset=0" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'total={d[\"total\"]} count={len(d[\"emails\"])} hasMore={d[\"hasMore\"]}')"
```
Expected: `total=106 count=20 hasMore=True`

```bash
# Page 2 — next 20
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=20&offset=20" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['emails'][0]['subject'])"
```
Expected: subject of the 21st most recent email (different from page 1)

```bash
# body_preview in list
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=5" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); [print(e.get('body_preview','')[:60]) for e in d['emails']]"
```
Expected: first 60 chars of body for each email (not empty)

### Step 2 — Server-side Search by Keyword

```bash
# Search searches subject + sender_email + sender_name + body_plain
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?q=invoice&limit=50" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'total={d[\"total\"]} count={len(d[\"emails\"])}')"
```
Expected: only emails matching "invoice" anywhere in subject, sender, or body

```bash
# Search with no results
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?q=zzznomatch999" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'total={d[\"total\"]} count={len(d[\"emails\"])} hasMore={d[\"hasMore\"]}')"
```
Expected: `total=0 count=0 hasMore=False`

### Step 3 — Email Drill-Down (Detail)

```bash
# Get an email ID from list
EMAIL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=1" \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['emails'][0]['id'])")

# Full email detail
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID" \
  | python3 -c "
import sys, json; d = json.load(sys.stdin)
print('subject:', d['email'].get('subject'))
print('signals:', len(d['signals']))
print('sentiment:', d['sentiment'])
print('thread emails:', len(d['thread']))
print('body_len:', len(str(d['email'].get('body_plain') or '')))"
```
Expected: `subject`, `signals[]`, `sentiment` object, `thread[]` array, `body_plain` with content

### Step 4 — NaN Safety Verification

```bash
# Invalid limit/offset → falls back to defaults (limit=50, offset=0), no crash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=abc&offset=xyz" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'total={d[\"total\"]} count={len(d[\"emails\"])} hasMore={d[\"hasMore\"]}')"
```
Expected: `total=106 count=50 hasMore=True` (NOT a 500 error)

### Step 5 — UI Verification

1. Open `/pulse/projects/<id>` → **Signals** tab (scroll to "Ingested emails" card)
2. **Search box**: type any word — list updates server-side within 350ms, spinner shows during fetch
3. **Body preview**: each email row shows a grey preview line below subject+sender
4. **Empty state**: search "zzznomatch" → shows `No emails match "zzznomatch"`
5. **Load more**: clear search → scroll down → click **"Load more emails"** → appends next 50
6. **Drill-down panel**: click any email → slide panel opens from right with:
   - Full subject, sender, date
   - Body text (scrollable)
   - Signal badges (escalation / risk / appreciation)
   - Sentiment score + label
   - Thread list (other emails in same thread)

### ✅ Scenario 11 Complete When:
- [x] Pagination returns correct `total`, `count`, and `hasMore=true/false`
- [x] `offset` shifts the result window correctly (page 2 ≠ page 1)
- [x] `body_preview` (200 chars) appears in list response
- [x] `?q=` searches subject + sender + body server-side (not just loaded emails)
- [x] UI search is debounced (350ms), shows spinner, shows empty-state message
- [x] Email drill-down returns `body_plain`, `signals[]`, `sentiment`, `thread[]`
- [x] Invalid `limit=abc` falls back to default 50 (no crash)

---

## Scenario 12: Body Masking & Email Privacy (mask_emails) ✅

**Tier:** Privacy / GDPR
**Features:** `mask_emails` config flag, body redaction, sender partial masking in emails list, drill-down, chat, and index endpoints
**What was implemented (Session 9):**
- Email list: `sender_email`, `sender_name`, `body_preview` → masked when flag is on
- Drill-down: `body_plain = "[body masked]"`, `body_html = null`, sender partially hidden
- Chat context & AI index: body replaced with `[body masked]`, sender masked
- UI toggle: **Settings tab → "Privacy & Email Masking"** card with red toggle switch + warning banner

### Setup

```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
PROJECT_ID="your-project-uuid-here"
```

### Step 1 — Enable mask_emails via API

```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config":{"mask_emails":true}}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('mask_emails:', d.get('config',{}).get('mask_emails'))"
```
Expected: `mask_emails: True`

### Step 1b — Enable via UI

1. Open `/pulse/projects/<id>` → **Settings** tab
2. Scroll to **"Privacy & Email Masking"** card at the bottom
3. Toggle the red switch → **ON**
4. Toast confirms: *"Email masking enabled — sender & body now hidden"*
5. Red warning banner appears below the toggle

### Step 2 — Verify Email List Is Masked

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=3" \
  | python3 -c "
import sys,json; d=json.load(sys.stdin)
for e in d['emails'][:2]:
    print(f'  subject={e.get(\"subject\",\"?\")[:30]!r}')
    print(f'  sender={e.get(\"sender_email\")}')
    print(f'  preview={e.get(\"body_preview\")}')
    print()"
```
Expected:
- `subject` → still visible (subjects are never masked)
- `sender_email` → `"Si***@gruve.ai"` (first 2 chars + *** + @domain)
- `body_preview` → `[body masked]`

### Step 3 — Verify Email Drill-Down Is Masked

```bash
EMAIL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=1" \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['emails'][0]['id'])")

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID" \
  | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('body_plain:', d['email'].get('body_plain'))
print('body_html:', d['email'].get('body_html'))
print('sender_email:', d['email'].get('sender_email'))"
```
Expected:
```
body_plain: [body masked]
body_html: None
sender_email: Si***@gruve.ai
```

### Step 4 — Disable Masking & Verify Restored

```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config":{"mask_emails":false}}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('mask_emails:', d.get('config',{}).get('mask_emails'))"

# Body should be restored
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('body restored:', str(d['email'].get('body_plain',''))[:80])"
```
Expected: `mask_emails: False` + actual email body content visible

### ✅ Scenario 12 Complete When:
- [x] `mask_emails: true` → `body_plain = "[body masked]"` in list & drill-down
- [x] `body_html = null` in drill-down when masked
- [x] `sender_email` shows `"Si***@domain.com"` format (2 chars + ***)
- [x] `body_preview` in list shows `[body masked]`
- [x] Chat / AI index context uses masked body when flag is on
- [x] UI toggle in Settings → Privacy card enables/disables with toast + warning banner
- [x] Disabling flag restores full email body and sender info

---

## Scenario 13: ReDoS Protection on Custom Rule Regex ✅

**Tier:** Security
**Features:** Max 300-char regex limit, catastrophic backtracking pattern detection
**What was implemented (Session 9):**
- Backend: `POST /rules` and `PATCH /rules/:id` both reject regex > 300 chars or with nested quantifiers (`(a+)+`, `([a-zA-Z]+)*`, `(b+)+`)
- Backend: `new RegExp()` syntax check rejects invalid patterns
- Frontend: live validation as-you-type — red border + error message for bad patterns, green border + "✓ Valid regex" for safe ones, Save button disabled while invalid

### Setup

```bash
TOKEN=$(curl -s -X POST http://localhost:4001/api/auth/token \
  -H "Content-Type: application/json" \
  -d '{"email":"siddhrajsinh.atodaria@gruve.ai"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
PROJECT_ID="your-project-uuid-here"
```

### Step 1 — Regex Too Long (> 300 chars) → 400

```bash
LONG=$(python3 -c "print('a'*301)")
curl -s -w " HTTP:%{http_code}" -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules" \
  -d "{\"name\":\"x\",\"signal_type\":\"escalation\",\"keywords\":[],\"regex\":\"$LONG\"}" \
  | python3 -c "import sys,json; parts=sys.stdin.read().split(' HTTP:'); d=json.loads(parts[0]); print(d.get('error'), '| HTTP', parts[1])"
```
Expected: `Regex pattern too long (max 300 chars) | HTTP 400`

### Step 2 — ReDoS Pattern `(a+)+` → 400

```bash
curl -s -w " HTTP:%{http_code}" -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules" \
  -d '{"name":"x","signal_type":"escalation","keywords":[],"regex":"(a+)+"}' \
  | python3 -c "import sys,json; parts=sys.stdin.read().split(' HTTP:'); d=json.loads(parts[0]); print(d.get('error'), '| HTTP', parts[1])"
```
Expected: `Regex pattern too complex (potential ReDoS) | HTTP 400`

### Step 3 — ReDoS Pattern `([a-zA-Z]+)*` → 400

```bash
curl -s -w " HTTP:%{http_code}" -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules" \
  -d '{"name":"x","signal_type":"risk","keywords":[],"regex":"([a-zA-Z]+)*"}' \
  | python3 -c "import sys,json; parts=sys.stdin.read().split(' HTTP:'); d=json.loads(parts[0]); print(d.get('error'), '| HTTP', parts[1])"
```
Expected: `Regex pattern too complex (potential ReDoS) | HTTP 400`

### Step 4 — PATCH Also Validates → 400

```bash
RULE_ID=$(curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules" \
  -d '{"name":"Valid","signal_type":"escalation","keywords":["cancel"]}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin).get('rule',{}).get('id',''))")

curl -s -w " HTTP:%{http_code}" -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules/$RULE_ID" \
  -d '{"regex":"(b+)+"}' \
  | python3 -c "import sys,json; parts=sys.stdin.read().split(' HTTP:'); d=json.loads(parts[0]); print(d.get('error'), '| HTTP', parts[1])"
```
Expected: `Regex pattern too complex (potential ReDoS) | HTTP 400`

### Step 5 — Valid Complex Regex Accepted → 201

```bash
curl -s -w " HTTP:%{http_code}" -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules" \
  -d '{"name":"Valid regex","signal_type":"risk","keywords":[],"regex":"(terminat|cancel).{0,30}(contract|agreement)"}' \
  | python3 -c "import sys,json; parts=sys.stdin.read().split(' HTTP:'); d=json.loads(parts[0]); print('id:', d.get('rule',{}).get('id','?')[:8], '| HTTP', parts[1])"
```
Expected: `id: <uuid> | HTTP 201`

### Step 6 — UI Validation (live as-you-type)

1. Go to `/pulse/projects/<id>` → **Settings** tab → **Custom Signal Rules** card → **Add Rule**
2. Enter regex `(a+)+` → input turns **red**, error shows: *"Pattern rejected — potential ReDoS..."*, Save button **disabled**
3. Enter regex `([a-zA-Z]+)*` → same red error
4. Enter `aaaa` (301 chars) → *"Pattern too long (301/300 chars)"*
5. Enter `(terminat|cancel).{0,30}contract` → input turns **green**, shows *"✓ Valid regex"*, Save button **enabled**

### ✅ Scenario 13 Complete When:
- [x] Regex > 300 chars → 400 "too long" (API + UI)
- [x] `(a+)+` → 400 "too complex" (API + UI red border)
- [x] `([a-zA-Z]+)*` → 400 "too complex" (API + UI)
- [x] PATCH also rejects bad regex → 400
- [x] Valid alternation `(terminat|cancel).{0,30}contract` → 201 accepted + green UI

---

## Scenario 14: Compare Page — Max 6 Project Cap

**Tier:** Comparative Analysis
**Features:** Maximum 6 projects selectable, amber warning banner, disabled buttons on excess projects
**What was implemented:**
- **Frontend** (`compare/page.tsx`): `MAX_COMPARE = 6` constant; `toggleProject()` blocks adding a 7th; `maxWarning` state drives amber banner; unselected chips get `opacity-40 cursor-not-allowed` when at max; counter shows `N / 6`
- **Backend** (`pulse.ts` `/v1/pulse/compare`): `.slice(0, 6)` hard-cap — even a direct API call with 7 IDs only processes 6

---

### Step 1 — Create 7 Projects (if you don't already have them)

> Skip this step if you already have 7+ Pulse projects.

```bash
TOKEN="your-jwt-token"
CONN_ID="your-connector-instance-id"

for i in 1 2 3 4 5 6 7; do
  curl -s -X POST \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    http://localhost:4001/v1/pulse/projects \
    -d "{\"name\": \"Cap Test $i\", \"connectorId\": \"gmail\", \"connectorInstanceId\": \"$CONN_ID\"}" \
    | python3 -m json.tool | grep '"id"'
done
```

### Step 2 — Open Compare Page
Navigate to: **Pulse → Compare** (top-right button on Pulse home)

All 7 project chips appear. Counter reads `0 / 6 selected`.

### Step 3 — Select Projects One by One
1. Click projects 1 → 2 → 3 → 4 → 5 → 6. Each selects normally (pill turns primary colour).
2. Header now shows **`6 / 6 selected`**.
3. Click project 7 → **amber warning banner** appears instantly:
   > _"Max 6 projects. Deselect one before adding another."_
4. Project 7 chip stays unselected and shows `opacity-40 cursor-not-allowed`.

### Step 4 — Deselect One and Re-add
1. Click project 3 to deselect it.
2. Counter drops to **`5 / 6 selected`**.
3. Warning banner disappears automatically.
4. Project 7 chip is now enabled again — click it to select. Counter shows `6 / 6`.

### Step 5 — API Hard-Cap (bypass test)
Even if someone bypasses the UI and sends 7 IDs, the backend only processes 6:

```bash
# Grab 7 project IDs
IDS=$(curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects \
  | python3 -c "import sys,json; ps=json.load(sys.stdin).get('projects',[]); print(','.join(p['id'] for p in ps[:7]))")

echo "Sending IDs: $IDS"

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/compare?ids=$IDS" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('Projects returned:', len(d.get('projects', [])))"
```

Expected output:
```
Projects returned: 6
```
(Not 7 — the backend silently drops the 7th.)

### ✅ Scenario 14 Complete When:
- [x] 7th project chip appears `opacity-40` + disabled after 6 are selected
- [x] Amber warning banner: _"Max 6 projects. Deselect one before adding another."_
- [x] Header counter shows `6 / 6 selected`
- [x] Deselecting one project removes warning and re-enables extras
- [x] Direct API call with 7 IDs returns only 6 projects (`slice(0, 6)` backend cap)

---

## Scenario 15: Signal Feedback & Accuracy Stats

**Tier:** ML Feedback Loop
**Features:** `correct` / `false_positive` / `missed` feedback on signals, bulk feedback, accuracy dashboard
**What was implemented:**
- **Backend** (`pulse.ts`):
  - `PATCH /v1/pulse/projects/:id/signals/:signalId/feedback` — single signal feedback (correct / false_positive / missed)
  - `PATCH /v1/pulse/projects/:id/signals/bulk-feedback` — update up to 200 signals at once
  - `GET /v1/pulse/projects/:id/signals/feedback-stats` — aggregated counts + `accuracy_pct`
  - DB columns `feedback`, `feedback_at`, `feedback_by` on `pulse_signals`
- **Frontend** (`projects/[id]/page.tsx`):
  - Accuracy badge in **Recent Signals** card header (green ≥80%, amber ≥60%, red <60%)
  - Per-signal `✓ Correct` / `✗ False positive` / `⚠ Missed signal` buttons in expanded signal row
  - Bulk-select checkboxes + bulk feedback toolbar
  - Feedback badge pill on each signal chip (persisted across page reload)

---

### Step 1 — Get a Signal ID

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

SIGNAL_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['recent'][0]['id'])")
echo "SIGNAL_ID=$SIGNAL_ID"
```

### Step 2 — Mark Signal as Correct

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/$SIGNAL_ID/feedback" \
  -d '{"feedback": "correct"}' | python3 -m json.tool
```
Expected: `{ "success": true }`

### Step 3 — Mark Another Signal as False Positive

```bash
SIGNAL_ID_2=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['recent'][1]['id'])")

curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/$SIGNAL_ID_2/feedback" \
  -d '{"feedback": "false_positive"}' | python3 -m json.tool
```
Expected: `{ "success": true }`

### Step 4 — Bulk Feedback

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/bulk-feedback" \
  -d "{\"signal_ids\": [\"$SIGNAL_ID\", \"$SIGNAL_ID_2\"], \"feedback\": \"correct\"}" \
  | python3 -m json.tool
```
Expected: `{ "updated": 2 }`

### Step 5 — Fetch Accuracy Stats

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/feedback-stats" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('total:', d['total'], '| correct:', d['correct'], '| fp:', d['false_positive'], '| accuracy:', str(d['accuracy_pct'])+'%')"
```
Example output: `total: 2 | correct: 2 | fp: 0 | accuracy: 100%`

Full JSON shape:
```json
{
  "total": 2,
  "correct": 2,
  "false_positive": 0,
  "missed": 0,
  "accuracy_pct": 100
}
```

### Step 6 — Invalid Feedback Value (400 guard)

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/$SIGNAL_ID/feedback" \
  -d '{"feedback": "wrong_value"}' | python3 -m json.tool
```
Expected HTTP 400: `{ "error": "feedback must be one of: correct, false_positive, missed" }`

### Step 7 — Verify in UI
1. Open project → **Signals** tab → Recent Signals card header
2. After rating any signal, the header shows:
   - `N rated` count (muted text)
   - Coloured accuracy badge: e.g. **`100% accuracy`** (green) or **`75% accuracy`** (amber)
   - False positive count if any: `1 false positives`
3. Click any signal row to expand → see **Review: ✓ Correct | ✗ False positive | ⚠ Missed signal** buttons
4. Click a button → pill updates instantly on the signal chip

### ✅ Scenario 15 Complete When:
- [x] Single signal feedback returns `{ success: true }`
- [x] Bulk feedback updates multiple signals → returns `{ updated: N }`
- [x] `feedback-stats` returns `accuracy_pct` (integer 0–100 or null)
- [x] UI accuracy badge visible in Recent Signals card header with correct colour
- [x] Invalid feedback value (e.g. `"wrong"`) returns HTTP 400
- [x] Feedback badge pill (`✓ Correct` / `✗ False positive` / `⚠ Missed`) shown on signal chip

---

## Scenario 16: Webhook URL Validation (Slack / Teams)

**Tier:** Alerts Security
**Features:** Frontend + backend HTTPS-only URL validation, server-side rejection of non-https URLs
**What was implemented:**
- **Backend** (`pulse.ts` `PATCH /projects/:id`): `/^https:\/\/.+/i` regex — rejects `http://`, `ftp://`, plain strings, empty-ish values
- **Frontend** (`projects/[id]/page.tsx` `handleSaveHealthSettings`): same `/^https:\/\/.+/i` check before the API call; `toast.error(...)` shown inline
- **Bug fixed (this session):** Both were using `https?://` (allowing insecure `http://`) → corrected to `https://` only

---

### Step 1 — Backend Rejects Plain `http://` Slack URL

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config": {"slack_webhook_url": "http://hooks.slack.com/evil"}}' \
  | python3 -m json.tool
```
Expected HTTP 400: `{ "error": "slack_webhook_url must be a valid https:// URL" }`

### Step 2 — Backend Rejects Plain String (no scheme)

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config": {"slack_webhook_url": "not-a-url-at-all"}}' \
  | python3 -m json.tool
```
Expected HTTP 400: `{ "error": "slack_webhook_url must be a valid https:// URL" }`

### Step 3 — Backend Rejects `ftp://` Teams URL

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config": {"teams_webhook_url": "ftp://not-https.com/hook"}}' \
  | python3 -m json.tool
```
Expected HTTP 400: `{ "error": "teams_webhook_url must be a valid https:// URL" }`

### Step 4 — Valid `https://` URL Is Accepted

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config": {"slack_webhook_url": "https://hooks.slack.com/services/T000/B000/xxxx"}}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('config',{}).get('slack_webhook_url','NOT SAVED'))"
```
Expected: `https://hooks.slack.com/services/T000/B000/xxxx`

### Step 5 — Empty String Clears the Webhook

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  -d '{"config": {"slack_webhook_url": ""}}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('cleared:', repr(d.get('config',{}).get('slack_webhook_url')))"
```
Expected: `cleared: ''` or `cleared: None` (empty is allowed — it clears the webhook)

### Step 6 — UI Validation (no server call needed)
1. Open project → **Settings** tab → scroll to **Webhook integrations**
2. Enter `http://hooks.slack.com/test` in Slack webhook field → click **Save settings**
3. A toast error appears: _"Slack webhook URL must start with https://"_ — no API call made
4. Change to `https://hooks.slack.com/test` → Save succeeds (200)

### ✅ Scenario 16 Complete When:
- [x] `http://` Slack URL → HTTP 400 from backend
- [x] Plain string (no scheme) → HTTP 400
- [x] `ftp://` Teams URL → HTTP 400
- [x] `https://` URL → HTTP 200, value saved in config
- [x] Empty string → accepted (clears webhook)
- [x] Both `slack_webhook_url` and `teams_webhook_url` validated independently
- [x] Frontend shows toast error before sending request (no wasted API call)

---

## Scenario 17: GDPR Data Erasure — Complete

**Tier:** Compliance
**Features:** Right to erasure — 12 tables purged, `last_ingested_at` reset, project record preserved
**What was implemented (this session):**
- **Backend** (`pulse.ts` `DELETE /projects/:id/data`): purges 12 tables including `pulse_notes` (previously missing), returns `{ erased: true, tables: [...], erased_at }` (was just `{ success: true }`)
- **Frontend** (`projects/[id]/page.tsx`): new **Danger Zone** card in Settings tab with red styling + `AlertDialog` confirmation before erasing; success toast shows table count; re-fetches data after erase

**Tables erased (12 total):**
`pulse_sentiments`, `pulse_signals`, `pulse_emails`, `pulse_health_scores`, `pulse_executive_summaries`, `pulse_action_items`, `pulse_custom_rules`, `pulse_sla_rules`, `pulse_notes`, `pulse_email_ingest_log`, `pulse_dashboard_components`, `pulse_dashboards`

---

### Step 1 — Confirm Data Exists Before Erasure

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); s=d.get('stats',{}); print('emails:', s.get('emailCount',0), '| escalations:', s.get('escalationCount',0))"
```
Expected: `emails: N | escalations: M` where N > 0

### Step 2 — Trigger GDPR Erasure via API

```bash
curl -s -X DELETE \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/data" \
  | python3 -m json.tool
```
Expected response:
```json
{
  "erased": true,
  "project_id": "<uuid>",
  "erased_at": "2026-03-21T...",
  "tables": [
    "pulse_sentiments", "pulse_signals", "pulse_emails",
    "pulse_health_scores", "pulse_executive_summaries",
    "pulse_action_items", "pulse_custom_rules", "pulse_sla_rules",
    "pulse_notes", "pulse_email_ingest_log",
    "pulse_dashboard_components", "pulse_dashboards"
  ]
}
```

### Step 3 — Verify Emails Gone

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=5" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('total:', d.get('total',0), '| count:', len(d.get('emails',[])))"
```
Expected: `total: 0 | count: 0`

### Step 4 — Verify Signals Gone

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('byType:', d.get('byType',[]), '| recent:', len(d.get('recent',[])))"
```
Expected: `byType: [] | recent: 0`

### Step 5 — Verify Ingest Log Gone

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest-log" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('log entries:', len(d.get('log',[])))"
```
Expected: `log entries: 0`

### Step 6 — Verify Health History Gone

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('history entries:', len(d.get('history',[])))"
```
Expected: `history entries: 0`

### Step 7 — Verify Project Record Still Exists

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('id:', d.get('id'), '| name:', d.get('name'), '| status:', d.get('status'))"
```
Expected: project prints with name and status — only data was erased, not the project shell.

### Step 8 — Verify lastIngestedAt Reset

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('lastIngestedAt:', d.get('lastIngestedAt'))"
```
Expected: `lastIngestedAt: None` (reset so next ingest starts from scratch)

### Step 9 — UI: Danger Zone Card

1. Open project → **Settings** tab → scroll to the bottom
2. A red-bordered **"Danger Zone — GDPR Data Erasure"** card is visible
3. Click **Erase Data** → `AlertDialog` appears:
   > _"This will permanently delete all emails, signals, health scores, dashboards, notes, custom rules, SLA rules, action items, and the ingest log..."_
4. Click **Yes, erase all data** → toast: _"All project data erased — 12 tables cleared"_
5. Page stats update to 0 emails, empty signals

### Step 10 — Re-ingest Works After Erasure

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest" \
  -d '{"sync": true}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('newCount:', d.get('newCount',0))"
```
Expected: `newCount > 0` (re-fetches from Gmail since pointer was reset to null)

### ✅ Scenario 17 Complete When:
- [x] `DELETE /data` returns `{ erased: true, tables: [...] }` with 12 table names
- [x] Emails count → 0 after erasure
- [x] Signals → empty after erasure
- [x] Ingest log → empty
- [x] Health history → empty
- [x] `pulse_notes` also erased (was missing before this session)
- [x] Project record still exists (name/status intact)
- [x] `lastIngestedAt` is `null`
- [x] UI: red Danger Zone card in Settings tab
- [x] UI: AlertDialog confirmation before erasure
- [x] Re-ingest after erasure fetches emails again

---

## Scenario 18: AI Chat (RAG over Project Emails)

**Tier:** AI Chat
**Features:** RAG chat over ingested emails, rate limiting (20 req/min), conversation history, fallback to direct LLM when AI service is down, streaming SSE endpoint, persistent chat history in localStorage
**What was implemented:**
- **Backend** (`pulse.ts`):
  - `POST /v1/pulse/projects/:id/index` — pushes up to 200 emails to AI service for vector indexing
  - `POST /v1/pulse/projects/:id/chat` — inline context (30 most recent emails, 800 chars each), forwards to AI service; falls back to direct Anthropic/OpenAI call if AI service is unreachable
  - `POST /v1/pulse/projects/:id/chat/stream` — SSE streaming version
  - 20 req/min in-memory rate limit per user (`chatRateMap`)
  - Mask-emails aware — context is redacted when `mask_emails = true`
- **Frontend** (`projects/[id]/page.tsx`): slide-out chat panel (right drawer), persistent `localStorage` history keyed by project, auto-scroll, streaming display, "Index emails" button, "Clear chat" button

---

### Step 1 — Index Emails into AI Service

> _Skip if AI service is not running — the `/chat` endpoint falls back to direct LLM automatically._

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/index" \
  | python3 -m json.tool
```
Expected (AI service running): `{ "indexed": 50, "collection": "pulse_<id>" }`
Expected (AI service down): `{ "error": "AI service unreachable: ..." }` HTTP 503

### Step 2 — Basic Chat Query

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/chat" \
  -d '{"query": "What are the main escalation issues in this project?"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('answer','ERROR:',d)[:300])"
```
Expected: AI answer referencing email subjects or signal data (e.g. "The main escalation is...").

### Step 3 — Escalation Summary Query

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/chat" \
  -d '{"query": "Summarize all risk signals detected in these emails"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('answer','')[:400])"
```

### Step 4 — Conversation History Carries Over

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/chat" \
  -d '{
    "query": "What should we do about it?",
    "history": [
      {"role": "user", "content": "What are the main risks?"},
      {"role": "assistant", "content": "The main risk is a delivery delay flagged in 3 emails."}
    ]
  }' | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('answer','')[:400])"
```
Expected: AI response references the delivery delay from conversation history context.

### Step 5 — Empty Query Returns 400

```bash
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/chat" \
  -d '{"query": ""}' \
  | python3 -m json.tool
```
Expected HTTP 400: `{ "error": "query required" }`

### Step 6 — Rate Limit (20 req/min)

```bash
# Fire 21 rapid requests — 21st should 429
for i in $(seq 1 21); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
    -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/chat" \
    -d '{"query": "ping"}')
  echo "Request $i: HTTP $STATUS"
done
```
Expected: requests 1–20 return `200`, request 21 returns `429`.

### Step 7 — UI: Chat Panel

1. Open any project with ingested emails
2. Click the **Ask AI** button (top-right of project page, chat bubble icon)
3. Right-side drawer opens
4. Type: _"What are the biggest risks in this project?"_ → press Enter
5. Streaming response appears token by token
6. Click **Index emails** button in chat header to re-index into AI service
7. Click **Clear** to wipe conversation history (also clears localStorage)
8. Close browser and reopen — previous conversation is restored from localStorage

### ✅ Scenario 18 Complete When:
- [x] `POST /index` returns `indexed > 0` (or graceful 503 if AI service down)
- [x] Chat returns coherent answer built from email context
- [x] History array carries prior Q&A into next request
- [x] Empty query → 400 `{ "error": "query required" }`
- [x] 21st request within 60s → 429 rate limit
- [x] Mask-emails flag redacts sender/body from chat context
- [x] Fallback to direct LLM when AI service is unreachable (Anthropic + OpenAI)
- [x] UI: slide-out chat panel with streaming display and localStorage persistence

---

## Scenario 19: Executive Summary Generation & PDF Export

**Tier:** Reporting
**Features:** AI-generated executive summaries, PDF export, CSV/JSON export formats
**What was implemented:**
- **Backend** (`pulse.ts`):
  - `POST /v1/pulse/projects/:id/summaries/generate` — calls AI service (or LLM fallback) to produce `summary_text`, `risk_themes`, `suggested_actions`, `period_start/end`
  - `GET /v1/pulse/projects/:id/summaries?limit=N` — paginated list of past summaries
  - `GET /v1/pulse/projects/:id/export?format=csv` — signal + email rows as downloadable CSV
  - `GET /v1/pulse/projects/:id/export?format=json` — full dump: emails + signals + health history + summaries
  - `GET /v1/pulse/projects/:id/export?format=pdf` — calls `buildPdfBuffer()` (pdfmake), returns `application/pdf`
- **Frontend** (`projects/[id]/page.tsx`):
  - **Generate Summary** button (Settings tab → Executive Summaries card + top action bar)
  - **Export CSV** and **Export PDF** buttons auto-download via `<a>.click()`
  - Summaries list rendered with risk themes + suggested actions

---

### Step 1 — Generate Executive Summary

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/summaries/generate" \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('ID:', d.get('id'))
print('Text preview:', str(d.get('summary_text',''))[:200])
print('Risk themes:', d.get('riskThemes') or d.get('risk_themes'))
print('Actions:', d.get('suggestedActions') or d.get('suggested_actions'))
"
```
Expected:
```
ID: <uuid>
Text preview: This project shows signs of...
Risk themes: ['Delivery delays', 'Budget overrun']
Actions: ['Schedule sync call', 'Escalate to management']
```

### Step 2 — List Summaries

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/summaries?limit=5" \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
for s in d.get('summaries', []):
    print(s['id'], '|', s.get('period_start','')[:10], '→', s.get('period_end','')[:10])
"
```
Expected: one line per summary showing id and date range.

### Step 3 — Export as CSV

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/export?format=csv" \
  -o /tmp/pulse-export.csv

# Show headers and first 3 rows
python3 -c "
import csv
with open('/tmp/pulse-export.csv') as f:
    rows = list(csv.reader(f))
for r in rows[:4]:
    print(r)
"
```
Expected first row (headers): `['type', 'external_id', 'subject', 'sender', 'received_at', 'signal_type', 'subtype', 'snippet']`

### Step 4 — Export as JSON

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/export?format=json" \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('emails:', len(d.get('emails', [])))
print('signals:', len(d.get('signals', [])))
print('healthHistory:', len(d.get('healthHistory', [])))
print('summaries:', len(d.get('summaries', [])))
"
```
Expected: counts > 0 for each field (if data has been ingested).

### Step 5 — Export as PDF

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/export?format=pdf" \
  -o /tmp/pulse-export.pdf

# Verify it's a real PDF
python3 -c "
with open('/tmp/pulse-export.pdf', 'rb') as f:
    header = f.read(5)
print('Valid PDF:', header == b'%PDF-')
"
```
Expected: `Valid PDF: True`

### Step 6 — UI: Generate & Export Buttons

1. Open project → **Settings** tab → scroll to **Executive Summaries** card
2. Click **Generate** → spinner → new summary appears with risk themes and suggested actions
3. Or use the **Generate summary** button in the top action bar (next to Export CSV/PDF)
4. Click **Export CSV** → browser downloads `pulse-<project-name>.csv`
5. Click **Export PDF** → browser downloads `pulse-<project-name>.pdf`

### ✅ Scenario 19 Complete When:
- [x] `POST /summaries/generate` returns `summary_text`, `riskThemes`, `suggestedActions`
- [x] `GET /summaries` list shows generated summaries with period dates
- [x] CSV export: first row is headers, subsequent rows are signal/email data
- [x] JSON export: contains `emails`, `signals`, `healthHistory`, `summaries` arrays
- [x] PDF export: file starts with `%PDF-` magic bytes (valid PDF)
- [x] UI: Generate Summary button in Settings tab + top action bar
- [x] UI: Export CSV and Export PDF buttons auto-download

---

## Scenario 20: Contacts View — Aggregated by Sender

**Tier:** CRM / Relationship Intelligence
**Features:** Contact-level aggregation, pagination, search by name/email, signal and sentiment per contact, risk level badge, top-escalator callout
**What was implemented:**
- **Backend** (`pulse.ts` `GET /projects/:id/contacts`):
  - Groups `pulse_emails` by `sender_email`, joins signals + sentiments
  - Returns per contact: `senderEmail`, `senderName`, `emailCount`, `lastEmailAt`, `escalations`, `risks`, `appreciation`, `avgSentiment`, `riskLevel` (high/medium/low), `isTopEscalator`
  - Supports `?q=` search (name or email), `?limit=` / `?offset=` with NaN-safe fallbacks
  - Ordered by `escalations DESC, emailCount DESC`
- **Frontend** (`projects/[id]/page.tsx` — Overview tab):
  - **Contacts card** shows up to 5 rows collapsed, "Show N more" expands all
  - Red/amber/green dot for risk level per contact
  - Red banner callout if one sender accounts for >50% of escalations (`isTopEscalator`)
  - Click any row → filters email list to that sender only; click again to clear

---

### Step 1 — List All Contacts

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=20&offset=0" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('total:', d['total'], '| returned:', len(d['contacts']))"
```
Expected: `total: N | returned: N` (one row per unique sender email)

### Step 2 — Verify Contact Fields

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=1" \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
c = d['contacts'][0]
print('name:', c['senderName'])
print('email:', c['senderEmail'])
print('emails:', c['emailCount'], '| escalations:', c['escalations'], '| risks:', c['risks'])
print('avgSentiment:', c['avgSentiment'])
print('riskLevel:', c['riskLevel'])
print('isTopEscalator:', c['isTopEscalator'])
"
```
Expected output (example):
```
name: Siddhrajsinh Atodaria
email: siddhrajsinh.atodaria@gruve.ai
emails: 47 | escalations: 8 | risks: 2
avgSentiment: -0.02
riskLevel: medium
isTopEscalator: True
```

### Step 3 — Search by Name or Email

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?q=gmail&limit=10" \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('total matching:', d['total'])
for c in d['contacts']:
    print(' -', c['senderEmail'])
"
```
Expected: only contacts whose email or name contains "gmail"

### Step 4 — Pagination

```bash
# Page 1
PAGE1=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=3&offset=0" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['total'], [c['senderEmail'] for c in d['contacts']])")
echo "Page 1: $PAGE1"

# Page 2
PAGE2=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=3&offset=3" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['total'], [c['senderEmail'] for c in d['contacts']])")
echo "Page 2: $PAGE2"
```
Expected: same `total` on both pages, different email addresses in the list.

### Step 5 — NaN-Safe Fallback

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=abc&offset=xyz" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('limit used:', d['limit'], '| offset used:', d['offset'])"
```
Expected: `limit used: 100 | offset used: 0` — bad params silently fall back to defaults, no crash.

### Step 6 — Ordered by Escalations (Highest Risk First)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=5" \
  | python3 -c "
import sys, json
d = json.load(sys.stdin)
for c in d['contacts']:
    print(f\"{c['escalations']} esc | {c['senderName']}\")
"
```
Expected: contacts printed in descending escalation order — highest first.

### Step 7 — UI: Contacts Card (Signals Tab)

1. Open project → **Signals** tab → scroll to **Contacts** card (appears above the Emails list)
2. Top 5 contacts shown with coloured risk dots (🔴 high / 🟡 medium / 🟢 low)
3. If one sender has >50% of all escalations → red banner: _"X is responsible for the majority of escalations"_
4. Click **Show N more** → all contacts expand
5. Click any contact row → email list below filters to that sender (filter pill appears)
6. Click the row again → filter clears

### ✅ Scenario 20 Complete When:
- [x] Contact list returns one row per unique sender email
- [x] Each contact has `senderEmail`, `senderName`, `emailCount`, `escalations`, `risks`, `appreciation`, `avgSentiment`, `riskLevel`, `isTopEscalator`
- [x] `?q=` search filters by name or email
- [x] Pagination: `total` consistent, `offset` shifts the window
- [x] `limit=abc` / `offset=xyz` → fallback to defaults, no crash
- [x] Ordered `escalations DESC, emailCount DESC`
- [x] UI: Contacts card is in **Signals tab** (not Overview) — risk-level dots, top-escalator banner, expand/collapse, click-to-filter emails

---

## Scenario 21: Action Items from Signals & Summaries

**Tier:** Workflow Management
**Features:** Manual action items, auto-create from summary's suggested actions, status tracking (open / done / dismissed), priority, due date
**What was implemented:**
- **Backend** (`pulse.ts`):
  - `GET /projects/:id/actions?status=open|done|all` — list ordered by priority then created_at
  - `POST /projects/:id/actions` — create manual action (title, priority, due_date, notes)
  - `PATCH /projects/:id/actions/:actionId` — update any field (title, notes, status, priority, due_date)
  - `DELETE /projects/:id/actions/:actionId` — remove action
  - `POST /projects/:id/actions/from-summary/:summaryId` — bulk-creates one action per `suggested_actions` string in the summary
- **Frontend** (`projects/[id]/page.tsx` — **Settings tab → Action items card**):
  - **Add task** button opens inline form (title, priority, due date, notes)
  - Checkbox to toggle open ↔ done (strikethrough on done)
  - Delete button per row
  - Open count badge in card header
  - **"Create as tasks"** link inside each executive summary → calls `from-summary` endpoint

---

### Step 1 — Create a Manual Action Item

```bash
TOKEN="your-jwt-token"
PROJECT_ID="your-project-uuid"

ACTION_ID=$(curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions" \
  -d '{"title":"Schedule emergency call with client","priority":"high","due_date":"2026-03-28","notes":"Address escalation from March 22 email"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['id'])")
echo "ACTION_ID=$ACTION_ID"
```
Expected: prints a UUID.

### Step 2 — List Actions (all / open / done)

```bash
# All actions
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions" \
  | python3 -c "
import sys,json
d=json.load(sys.stdin)
for a in d['actions']:
    print(a['status'], '|', a['priority'], '|', a['title'])
"

# Only open
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions?status=open" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('open count:', len(d['actions']))"
```
Expected: high-priority items appear first, `status=open` filter returns only open items.

### Step 3 — Mark Action as Done

```bash
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions/$ACTION_ID" \
  -d '{"status":"done"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('status:', d.get('status'))"
```
Expected: `status: done`

### Step 4 — Auto-Create from Executive Summary

```bash
# Get latest summary ID
SUMMARY_ID=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/summaries?limit=1" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['summaries'][0]['id'])")
echo "SUMMARY_ID=$SUMMARY_ID"

# Bulk-create action items from its suggested_actions
curl -s -X POST \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions/from-summary/$SUMMARY_ID" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('created:', d['created'], '|', d['message'])"
```
Expected: `created: 2 | Created 2 action items from summary.`

### Step 5 — Update Title & Delete

```bash
# Update title
curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions/$ACTION_ID" \
  -d '{"title":"UPDATED: Call rescheduled to Monday","priority":"medium"}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('title'))"

# Delete
curl -s -X DELETE \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/actions/$ACTION_ID" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('success'))"
```
Expected: updated title prints, then `True` on delete.

### Step 6 — UI: Action Items Card (Settings Tab)

1. Open project → **Settings** tab → scroll to **Action items** card
2. Open badge in header shows count of open/in-progress items
3. Click **Add task** → inline form expands (title, priority, due date, notes)
4. Fill in title → click **Save task** → item appears in list immediately
5. Click the **checkbox** on any item → it turns green with strikethrough (done)
6. Click it again → reverts to open
7. Click the **trash icon** → item removed
8. Go to **Executive Summaries** card → expand any summary → click **+ Create as tasks** → toast confirms how many created → scroll to Action items to see them

### ✅ Scenario 21 Complete When:
- [x] `POST /actions` creates action with `status: open`
- [x] `GET /actions` returns ordered list (high priority first)
- [x] `GET /actions?status=open` filters correctly
- [x] `PATCH /actions/:id` updates status to `done` / `dismissed`
- [x] `DELETE /actions/:id` removes the item
- [x] `POST /actions/from-summary/:summaryId` bulk-creates one item per suggested action
- [x] UI: **Settings tab** → Action items card with Add task form, checkbox toggle, delete
- [x] UI: "Create as tasks" button inside Executive Summaries auto-populates the list

---

## Scenario 22: Notes on Emails & Signals ✅

**Tier:** Collaboration
**Status:** ✅ Implemented — backend fully complete, frontend Notes card in Settings tab
**Features:** Free-form notes per project, linked to emails or signals, inline edit/delete

### Where to find the UI

Open a Pulse project → **Settings tab** → scroll to **Project Notes** card (above the Danger Zone).

Click **Add note** → choose note type (Project / Email / Signal) → write text → **Save note**.
Saved notes show inline with edit (pencil) and delete (trash) buttons.

---

### Step 1 — Add a project-level note via API

```python
import requests, os

BASE = "http://localhost:4001"
TOKEN = os.environ["TOKEN"]
PROJECT_ID = os.environ["PROJECT_ID"]
H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

resp = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes", headers=H, json={
    "body": "Spoke with client PM — escalation confirmed urgent. Follow-up Friday."
})
print(resp.status_code, resp.json())
NOTE_ID = resp.json()["id"]
print("NOTE_ID =", NOTE_ID)
```

Expected: `201`, `{id, body, project_id, entity_type: null, entity_id: null, ...}`

---

### Step 2 — Add a note linked to an email

```python
# First get an email ID
emails_resp = requests.get(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/emails?limit=1", headers=H)
email_id = emails_resp.json()["emails"][0]["id"]
print("EMAIL_ID =", email_id)

resp2 = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes", headers=H, json={
    "entity_type": "email",
    "entity_id": email_id,
    "body": "This email triggered SLA breach — escalated to tier-1 support."
})
print(resp2.status_code, resp2.json())
```

Expected: `201`, note with `entity_type: "email"`, `entity_id: <email_id>`

---

### Step 3 — Add a note linked to a signal

```python
signals_resp = requests.get(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/signals", headers=H)
signal_id = signals_resp.json()["recent"][0]["id"]
print("SIGNAL_ID =", signal_id)

resp3 = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes", headers=H, json={
    "entity_type": "signal",
    "entity_id": signal_id,
    "body": "Verified with team lead — real escalation, not noise. Marked for review."
})
print(resp3.status_code, resp3.json())
```

---

### Step 4 — List all notes for project

```python
resp4 = requests.get(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes", headers=H)
notes = resp4.json()["notes"]
for n in notes:
    print(n["id"], n.get("entity_type"), n["body"][:60])
```

Expected: list of notes ordered by `created_at DESC`

---

### Step 5 — Filter notes by entity

```python
# Only email notes
resp5 = requests.get(
    f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes?entity_type=email&entity_id={email_id}",
    headers=H
)
print([n["body"][:60] for n in resp5.json()["notes"]])
```

Expected: only notes with `entity_type=email` and matching `entity_id`

---

### Step 6 — Update a note

```python
resp6 = requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes/{NOTE_ID}", headers=H, json={
    "body": "Updated: follow-up rescheduled to Monday."
})
print(resp6.status_code, resp6.json()["body"])
```

Expected: `200`, updated body text

---

### Step 7 — Delete a note

```python
resp7 = requests.delete(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/notes/{NOTE_ID}", headers=H)
print(resp7.status_code, resp7.json())
```

Expected: `200`, `{"deleted": true}`

---

### UI test steps

1. Open project → **Settings tab** → scroll to **Project Notes** card
2. Click **Add note** → select "Project note (general)" → type a note → **Save note** → note appears in list
3. Click pencil icon → edit text → **Save** → note updates inline
4. Click trash icon → note removed from list
5. Add another note with type "Email note" (you'd need to attach it via API with an entity_id for filtering; UI creates general/project-level notes)
6. Reload page → notes persist

**Completion note:** UI: Notes card is in **Settings tab** (above Danger Zone). The dropdown lets you label a note as project/email/signal type. Filtering by entity_id is API-only (useful for inline drill-down views in future).

---

## Scenario 23: SLA Rules & Response Time Monitoring ✅

**Tier:** SLA
**Status:** ✅ Implemented — backend + frontend both complete
**Features:** Response time SLA rules per signal type, window hours, alert email, toggle active/inactive, delete

### Where to find the UI

Open project → **Settings tab** → scroll to **SLA Rules** card. Click **Add SLA rule** → fill name, window (hours), applies-to (all / escalation / risk / appreciation) → Save. Toggle active/inactive with the toggle button; delete with trash icon.

---

### Step 1 — Create SLA rule for escalations

```python
import requests, os

BASE = "http://localhost:4001"
TOKEN = os.environ["TOKEN"]
PROJECT_ID = os.environ["PROJECT_ID"]
H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

resp = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules", headers=H, json={
    "name": "Urgent Escalation SLA",
    "window_hours": 4,
    "applies_to": "escalation",
    "alert_email": "gruvesid@gmail.com"
})
print(resp.status_code, resp.json())
SLA_ID = resp.json()["id"]
print("SLA_ID =", SLA_ID)
```

Expected: `201`, `{id, name, window_hours: 4, applies_to: "escalation", active: 1}`

---

### Step 2 — Create SLA rule for all signals

```python
resp2 = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules", headers=H, json={
    "name": "General Response SLA",
    "window_hours": 24,
    "applies_to": "all"
})
print(resp2.status_code, resp2.json())
```

Expected: `201`, `{id, name: "General Response SLA", window_hours: 24, applies_to: "all"}`

---

### Step 3 — List SLA rules

```python
resp3 = requests.get(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules", headers=H)
rules = resp3.json()["rules"]
for r in rules:
    print(r["name"], r["window_hours"], "h →", r["applies_to"], "active:", r["active"])
```

Expected: both rules listed, ordered by `created_at DESC`

---

### Step 4 — Update (change window hours)

```python
resp4 = requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules/{SLA_ID}", headers=H, json={
    "window_hours": 2
})
print(resp4.status_code, resp4.json()["window_hours"])
```

Expected: `200`, `2`

---

### Step 5 — Toggle active/inactive

```python
# Toggle off
resp5 = requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules/{SLA_ID}", headers=H, json={
    "active": False
})
print("active:", resp5.json()["active"])

# Toggle back on
resp5b = requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules/{SLA_ID}", headers=H, json={
    "active": True
})
print("active:", resp5b.json()["active"])
```

---

### Step 6 — Delete SLA rule

```python
resp6 = requests.delete(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/sla-rules/{SLA_ID}", headers=H)
print(resp6.status_code, resp6.json())
```

Expected: `200`, `{"deleted": true}`

---

### UI test steps

1. Open project → **Settings tab** → scroll to **SLA Rules** card
2. Click **Add SLA rule** → name: "Escalation 4h SLA", window: 4, applies to: escalation, alert email: your email → Save
3. Rule appears in list with toggle (active) and trash icon
4. Click toggle → rule goes inactive (greyed out)
5. Click trash → confirmation → rule removed

**Completion note:** SLA rules are stored in `pulse_sla_rules` table. The alert system fires when a signal of the matching type has received no response within `window_hours`. Toggle and delete both work from the UI in Settings tab.

---

## Scenario 24: Data Retention & Auto-Purge ✅

**Tier:** Data Management
**Status:** ✅ Implemented — backend complete, frontend Data Retention card added to Settings tab
**Features:** Configurable `retention_days` per project, manual purge, cascade deletes signals + sentiments

### Where to find the UI

Open project → **Settings tab** → **Data Retention** card (between Privacy and Notes).
Set retention days → **Save**. Click **Purge now** to immediately delete old emails.

---

### Step 1 — Set retention policy via API

```python
import requests, os

BASE = "http://localhost:4001"
TOKEN = os.environ["TOKEN"]
PROJECT_ID = os.environ["PROJECT_ID"]
H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

resp = requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}", headers=H, json={
    "config": {"retention_days": 90}
})
print(resp.status_code, resp.json().get("config", {}).get("retention_days"))
```

Expected: `200`, `90`

---

### Step 2 — Trigger retention purge (90-day window)

```python
resp2 = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/retention/purge", headers=H, json={})
r = resp2.json()["result"]
print(f"Purged: {r['purgedEmails']} emails, {r['purgedSignals']} signals, {r['purgedSentiments']} sentiments")
print(f"Retention window: {r['retentionDays']} days")
```

Expected: counts of purged rows (0 if all emails are within 90 days)

---

### Step 3 — Force-purge with 1-day window to confirm deletion works

```python
# Set 1-day retention temporarily
requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}", headers=H, json={
    "config": {"retention_days": 1}
})

# Purge — should delete everything older than 1 day
resp3 = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/retention/purge", headers=H, json={})
r3 = resp3.json()["result"]
print(f"Purged {r3['purgedEmails']} emails (1-day window)")

# Restore to 90-day retention
requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}", headers=H, json={
    "config": {"retention_days": 90}
})
print("Restored to 90-day retention")
```

Expected: `purgedEmails` > 0 if any emails exist older than 1 day

---

### Step 4 — Override retention at purge time

```python
# Pass retentionDays in body to override project config just for this run
resp4 = requests.post(f"{BASE}/v1/pulse/projects/{PROJECT_ID}/retention/purge", headers=H, json={
    "retentionDays": 30
})
r4 = resp4.json()["result"]
print(f"Purge with 30-day override: {r4['purgedEmails']} emails removed")
```

---

### UI test steps

1. Open project → **Settings tab** → **Data Retention** card
2. Change retention days to `30` → click **Save** → toast: "Retention policy set to 30 days"
3. Click **Purge now** → confirm dialog → toast shows how many emails/signals purged
4. Purge result banner appears: "Purged X emails and Y signals removed"
5. Reload → email count in Overview reflects the purge

**Completion note:** Purge cascades — deleting emails also removes their signals and sentiments. Health scores and executive summaries are preserved. Default retention = 90 days if not configured.

---

## Scenario 25: Command Center — Multi-Project Overview ✅

**Tier:** Enterprise
**Status:** ✅ Implemented — backend + frontend both complete
**Features:** Portfolio view, RED/AMBER/GREEN counts, per-account signals + open actions, health trend, priority sort

### Where to find the UI

Navigate to **`/pulse`** — this IS the Command Center. The main Pulse page shows:
- Summary banner: RED / AMBER / GREEN / No Data counts
- Account cards sorted by health severity then priority
- Each card: health badge, score, escalation/risk/appreciation counts, trend arrow, open actions

---

### Step 1 — Fetch Command Center summary

```python
import requests, os

BASE = "http://localhost:4001"
TOKEN = os.environ["TOKEN"]
H = {"Authorization": f"Bearer {TOKEN}"}

resp = requests.get(f"{BASE}/v1/pulse/command-center", headers=H)
data = resp.json()
s = data["summary"]
print(f"RED: {s['red']}  AMBER: {s['amber']}  GREEN: {s['green']}  No data: {s['noData']}  Total: {s['total']}")
```

Expected: `{ red: N, amber: N, green: N, noData: N, total: N }` — counts across all your projects

---

### Step 2 — Inspect per-account detail

```python
for acct in data["accounts"]:
    health = acct["health"]["score"].upper() if acct["health"] else "NO DATA"
    score = round(acct["health"]["scoreNumeric"]) if acct["health"] else "—"
    sigs = acct["signals"]
    print(f"{acct['name']:30s} {health:7s} {score:>3}  esc={sigs['escalation']} risk={sigs['risk']} appr={sigs['appreciation']}  trend={acct['trend']}  actions={acct['openActions']}")
```

Expected: one row per project with `health`, `scoreNumeric`, signal counts, `trend` (improving/worsening/stable), `openActions`

---

### Step 3 — Verify sort order (health severity → priority)

```python
for acct in data["accounts"]:
    print(acct["name"], "→", acct["health"]["score"] if acct["health"] else "no-data", "|", acct["priority"])
```

Expected: RED projects first, then AMBER, then GREEN (within same health: tier1 before tier2 before tier3)

---

### Step 4 — Set client name + priority, verify they appear

```python
PROJECT_ID = os.environ["PROJECT_ID"]
H2 = {**H, "Content-Type": "application/json"}

# Set client name and priority
requests.patch(f"{BASE}/v1/pulse/projects/{PROJECT_ID}", headers=H2, json={
    "config": {"client_name": "Acme Corp", "priority": "tier1"}
})

# Re-fetch and find the project
resp2 = requests.get(f"{BASE}/v1/pulse/command-center", headers=H)
match = [a for a in resp2.json()["accounts"] if a["id"] == PROJECT_ID]
if match:
    print("clientName:", match[0]["clientName"])
    print("priority:", match[0]["priority"])
```

Expected: `clientName: "Acme Corp"`, `priority: "tier1"` — and this project now sorts to the top among same-health projects

---

### Step 5 — Performance: two rapid calls

```python
import time

t1 = time.time()
requests.get(f"{BASE}/v1/pulse/command-center", headers=H)
t2 = time.time()
requests.get(f"{BASE}/v1/pulse/command-center", headers=H)
t3 = time.time()

print(f"First call:  {(t2 - t1)*1000:.0f} ms")
print(f"Second call: {(t3 - t2)*1000:.0f} ms")
```

Expected: second call faster (DB query caching + in-process query reuse)

---

### UI test steps

1. Open **`/pulse`** — see the Command Center
2. Summary bar at top shows RED / AMBER / GREEN / No Data totals
3. Each project card shows: health badge (color-coded), score (0–100), escalation/risk/appreciation pill counts, trend arrow (↑↓–), open action item count
4. Cards sorted: RED first, then AMBER, then GREEN; within same health: tier1 before tier2
5. Click any card → opens the project detail page
6. Open DevTools → Network tab → filter `/command-center` — exactly **1 request** on page load (no blinking loop)
7. Leave page open → after 5 min a silent background refresh fires — **no loading spinner** (auto-refresh is non-blocking)

**Completion note:** The `/pulse/command-center` URL redirects to `/pulse` — the main Pulse page IS the command center. Sort order: RED → AMBER → GREEN, then by tier1 → tier2 → tier3, then by escalation count descending.

---

## Scenario 26: Frontend Auth Token Caching & Rate-Limit Resilience ✅

**Tier:** Infrastructure
**Features:** `sessionStorage` JWT cache (1-hour TTL), 429 auto-retry with 2s backoff, global rate limit 500/min
**What was implemented (Session 5):**
- `useApiToken.ts` — caches JWT in `sessionStorage` keyed by user email; skips `/api/auth/token` fetch if cache is fresh
- 429 handling — retries the token fetch once after 2 seconds when rate-limited
- Token cleared from cache on sign-out / session change
- `apps/api/src/index.ts` — global rate limit raised from `rateLimit(100, 60000)` → `rateLimit(500, 60000)`

**Why this was needed:** Every page navigation (and every React remount of the `useApiToken` hook) triggered a fresh `POST /api/auth/token` call. With the old 100 req/min limit shared across all browser traffic to localhost, this quickly exhausted the bucket → 429 → `token` stayed `null` → `api.isReady = false` → all Pulse pages (and other pages) showed an infinite loading spinner.

---

### Step 1 — Verify Token Is Cached in SessionStorage

1. Open browser DevTools → **Application** → **Session Storage** → `http://localhost:3001`
2. After login, look for key `gruveon_api_token`
3. Expected value (JSON):
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "cachedEmail": "siddhrajsinh.atodaria@gruve.ai",
  "expiresAt": 1742000000000
}
```
4. `expiresAt` should be ~1 hour from now

### Step 2 — Verify No Repeated Token Calls on Navigation

1. Open DevTools → **Network** tab
2. Filter by `auth/token`
3. Navigate between: `/pulse` → `/pulse/command-center` → `/pulse/compare` → `/pulse` → settings
4. **Expected:** Only **1** call to `/api-backend/api/auth/token` (first page load)
5. **Old behavior (before fix):** A new token call on every page navigation

### Step 3 — Verify Token Cache Expiry Behaviour

```bash
# Manually expire the token by editing sessionStorage in DevTools Console:
sessionStorage.setItem('gruveon_api_token', JSON.stringify({
  token: 'expired',
  cachedEmail: 'siddhrajsinh.atodaria@gruve.ai',
  expiresAt: Date.now() - 1000  // 1 second in the past
}))
```
Then navigate to `/pulse` → the hook should detect the expired cache, clear it, and fetch a fresh token.

### Step 4 — Verify Rate Limit Is Now 500/min

```bash
# Fire 150 rapid requests (was impossible with old 100/min limit)
for i in $(seq 1 150); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    http://localhost:4001/health
done | sort | uniq -c
```
Expected: all `200` (no 429s). With old 100/min limit, requests 101+ would return 429.

### Step 5 — Verify Sign-Out Clears Cache

1. Open DevTools → Application → Session Storage — confirm `gruveon_api_token` exists
2. Sign out from the app
3. Check Session Storage again → `gruveon_api_token` **should be gone**
4. Sign back in → new cache entry created

### Step 6 — Simulate 429 Retry Logic

```bash
# Temporarily hammer the rate limit, then verify the app recovers
# This tests that the 2s retry in useApiToken works

# 1. Delete the cached token so the app will try to fetch
# In browser console:
sessionStorage.removeItem('gruveon_api_token')

# 2. Hammer the API rate limit with 510 quick requests
for i in $(seq 1 510); do curl -s http://localhost:4001/health > /dev/null; done

# 3. Immediately navigate to /pulse in the browser
# Expected: brief delay (~2s for retry), then page loads normally
# The spinner should not stay forever — the retry recovers the token
```

### ✅ Scenario 26 Complete When:
- [ ] `gruveon_api_token` visible in Session Storage after login
- [ ] Only 1 `auth/token` network call for entire session (regardless of page navigations)
- [ ] Expired cache → fresh fetch on next navigation
- [ ] Sign-out clears the cache
- [ ] 150 rapid requests to API → no 429 errors (was 100 req/min, now 500 req/min)
- [ ] Pulse page loads without infinite spinner after rate-limit burst

### Implementation Notes

| File | Change |
|------|--------|
| `apps/web/src/hooks/useApiToken.ts` | Added `getCachedToken`, `setCachedToken`, `clearCachedToken` helpers; cache check before fetch; 429 retry logic |
| `apps/api/src/index.ts` | `rateLimit(100, 60000)` → `rateLimit(500, 60000)` |

---

## Quick API Reference (All Endpoints)

```bash
# ── Projects ────────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4001/v1/pulse/projects | jq '[.[] | {id, name, health}]'
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4001/v1/pulse/projects/$PROJECT_ID | jq
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects \
  -d '{"name":"New Project","connectorId":"gmail","connectorInstanceId":"CONN_ID"}' | jq
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID \
  -d '{"config":{"mask_emails":true,"retention_days":90}}' | jq

# ── Ingest ──────────────────────────────────────────────────────────
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest -d '{"sync":true}' | jq
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/ingest-log | jq '.log[:3]'

# ── Emails ──────────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails?limit=20&offset=0&q=urgent" | jq
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/emails/$EMAIL_ID | jq

# ── Signals ─────────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals | jq '.byType'
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/reextract | jq
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signals/feedback-stats | jq

# ── Health ──────────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health | jq '{score:.score}'
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/health/recompute | jq '.score'
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/command-center | jq '{red:.red, amber:.amber, green:.green}'

# ── Analytics ───────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/sentiment-trend?days=30" | jq
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/signal-trend?days=30" | jq
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/risk-keywords | jq '.[0:5]'

# ── Contacts ────────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/contacts?limit=20&q=client" | jq

# ── Custom Rules ────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules | jq '.rules'
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/rules \
  -d '{"name":"Churn risk","signal_type":"risk","keywords":["cancel","churning"],"confidence":0.9}' | jq

# ── Dashboards ──────────────────────────────────────────────────────
curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards | jq
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards \
  -d '{"name":"Executive Morning Brief"}' | jq
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/dashboards/$DASH_ID/run-all | jq

# ── AI Chat ─────────────────────────────────────────────────────────
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/index | jq '{indexed:.indexed}'
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/chat \
  -d '{"query":"What are the main risks?"}' | jq '.answer'

# ── Summaries & Export ──────────────────────────────────────────────
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/summaries/generate | jq
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/v1/pulse/projects/$PROJECT_ID/export?format=json" | jq '{emails:(.emails|length)}'

# ── GDPR ────────────────────────────────────────────────────────────
curl -s -X DELETE -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/data | jq '{erased:.erased}'

# ── Retention ───────────────────────────────────────────────────────
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4001/v1/pulse/projects/$PROJECT_ID/retention/purge | jq
```

---

## Master Verification Checklist

### Foundation (Scenario 1)
- [ ] Gmail connector active for `gruvesid@gmail.com`
- [ ] Project created with correct `connectorId` and `connectorInstanceId`
- [ ] First ingest shows `newCount > 0`, `skippedCount: 0`
- [ ] Ingest log: `status: success`, duration visible
- [ ] Second ingest → `newCount: 0, skippedCount: N` (dedup by `message_id`)
- [ ] Stats cards show `emailCount > 0` after ingest
- [ ] Health score computed: GREEN / AMBER / RED badge
- [ ] Connector type badge (Gmail / Outlook) visible in project list
- [ ] Email row clickable → drill-down slide panel opens
- [ ] Pause sets `status: paused`; scheduled ingest skips paused projects
- [ ] Resume sets `status: active`; auto-ingest resumes
- [ ] Outlook connector (if configured): connects, ingests, shows Outlook badge

### Signal Engine (Scenario 2)
- [ ] All 10 subtypes detected across test emails (5 escalation, 3 risk, 2 appreciation)
- [ ] `reextract` processes all unprocessed emails
- [x] Signal rows include `confidence`, `snippet`, `raw_span`, `velocity_delta` *(verified Session 6)*
- [x] `GET /signals/:signalId` returns nested `email` + `sentiment` objects *(verified Session 6)*
- [x] Filter `?byType=escalation` scopes both `byType` counts and `recent` rows *(verified Session 6)*
- [x] `?recent=N` returns at most N rows *(verified Session 6)*
- [x] `GET /signals/feedback-stats` returns JSON (routing guard working) *(verified Session 6)*
- [x] Project stats: `escalationCount`, `riskCount`, `appreciationCount`, `avgSentiment` as flat fields *(verified Session 6)*
- [ ] Appreciation email → `sentiment.label: positive`
- [ ] Urgent email → `sentiment.label: negative`
- [ ] Neutral status update → `sentiment.label: neutral`, no signals
- [ ] `velocity_delta` populated for emails in same thread
- [ ] Competitor names configured → `competitor_mention` risk signals detected
- [ ] Word boundary check: "cancelling" does NOT match `cancel`
- [ ] AI service `/pulse/extract-signals` returns correct signals
- [ ] AI service `/pulse/sentiment` returns correct label + score
- [ ] LLM fallback: vague text without keywords → AI still returns signals

### Dashboard Builder
- [ ] KPI Tile renders number from AI prompt
- [ ] Insight Text renders 2-3 paragraph AI analysis
- [ ] Table renders columns + rows
- [ ] Chart renders bar/line/area chart
- [ ] Run All populates all components simultaneously

### Privacy & Security
- [ ] `mask_emails: true` → body masked, sender partially masked
- [ ] Chat/index endpoints also respect masking
- [ ] Regex > 300 chars → 400 rejected
- [ ] `(a+)+` pattern → 400 rejected (ReDoS)
- [ ] Non-HTTPS webhook URL → 400 rejected

### Enterprise Features
- [ ] Compare page shows up to 6 projects (7th blocked with warning)
- [ ] Signal feedback marks correct/false_positive/missed
- [ ] Feedback stats show accuracy percentage
- [ ] GDPR erasure empties all 8 tables, resets ingest pointer
- [ ] Re-ingest after erasure works correctly
- [ ] Command center shows portfolio health counts
- [ ] Command center loads without blinking (no re-render loop)
- [ ] Auto-refresh (5 min) updates silently — no full-page spinner

### Frontend Infrastructure (Session 5)
- [ ] `gruveon_api_token` appears in Session Storage after login
- [ ] Only 1 `auth/token` API call per session regardless of page navigations
- [ ] Sign-out clears the session storage cache
- [ ] Pulse page loads even after rate-limit burst (429 retry works)

### Data Management
- [ ] Retention purge deletes emails older than N days
- [ ] CSV export has correct headers
- [ ] JSON export contains emails + signals + health
- [ ] PDF export is a valid PDF file

### AI Features
- [ ] RAG index returns `indexed > 0`
- [ ] Chat answers question about email data
- [ ] Conversation history carries context
- [ ] Empty query → 400
- [ ] Executive summary generation works
- [ ] Action items auto-created from summary

---

## Prompt Quality Guide

| Do | Avoid |
|----|-------|
| `"How many escalation signals? Return total count."` | `"Show me stuff"` |
| `"Bar chart: signal types as labels, counts as values"` | `"Make a chart"` |
| `"Columns: Type, Count, Severity (High/Medium/Low)"` | `"Give me a table"` |
| `"Write 3 paragraphs: health, risks, actions"` | `"Analyze the project"` |
| `"Trend up if score > 0, down if score < 0"` | (omitting direction) |
| `"Reference specific email signals in your answer"` | (generic request) |

The richer the prompt, the more precise the AI output.
