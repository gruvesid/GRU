# Orbit ↔ Pulse Agent Integration — Complete Step-by-Step UI Guide

This guide walks you through the full end-to-end flow: enable the Ask button in Pulse → everything sets up automatically (emails indexed, agent created, embed script generated) → test the Ask button → embed on any website.

---

## What You Are Building

```
Gmail Emails (already synced into Pulse)
          │
          ▼  [ONE CLICK: Enable Ask Button toggle in Settings]
     Auto-setup runs:
       1. Index emails → vector store (Qdrant)
       2. Create Orbit Data Source  → "{Project} (Pulse)"
       3. Create Orbit Agent        → "{Project} Agent"
       4. Generate API key + embed script
          │
          ├─────────────────────────────────────────┐
          ▼                                         ▼
   Pulse "Ask AI" button                    Embed Script
   (floating button on project page)    (paste into any website)
```

**One toggle. Everything automatic.** No manual steps in Orbit needed.

---

## Services That Must Be Running

| Service | URL | How to verify |
|---------|-----|---------------|
| Web (Next.js) | http://localhost:3001 | Opens login page |
| API Gateway | http://localhost:4001 | `curl http://localhost:4001/health` → `{"ok":true}` |
| AI Service | http://localhost:8001 | `curl http://localhost:8001/health` → `{"status":"ok"}` |
| Qdrant (vector DB) | http://localhost:6333 | `curl http://localhost:6333/collections` → JSON |
| Redis | localhost:6379 | Required for background jobs |

**Start everything:**
```bash
pnpm run dev   # from project root
```

> If Qdrant is not running, indexing still works but chat falls back to inline context. Start Qdrant for full semantic search.

---

## PHASE 1 — Open Your Pulse Project

### Step 1 · Sign In

1. Open **http://localhost:3001**
2. Enter your email and password → you land on the main dashboard

### Step 2 · Open a Pulse Project

1. Click **Pulse** in the left sidebar
2. Click the project you want (e.g., **"Gruve Pulse"** or **"xxx"**)
3. You land on the project page with:
   - Health score badge (RED / AMBER / GREEN)
   - Connection, Emails, Signals, Last Sync info in the header
   - Tabs: **Overview · Signals · Dashboards · Settings**

> Make sure the project has synced emails. You should see a count like `113 ingested` in the header. If 0, run a sync first.

---

## PHASE 2 — One-Click Agent Setup

### Step 3 · Open Settings Tab

1. Click the **Settings** tab (gear icon) at the top of the project page
2. The full settings page loads — it's long, scroll all the way to the bottom

### Step 4 · Find the "Ask Agent — Orbit Integration" Card

Near the very bottom of the Settings page (just above the purple "Ask AI" floating button), you will see:

```
╔══════════════════════════════════════════════════════════════╗
║  ✨  Ask Agent — Orbit Integration                           ║
║  Enable the Ask button to automatically index this           ║
║  project's emails, create an Orbit agent, and generate       ║
║  an embed script — all in one click.                         ║
║                                                              ║
║  ┌──────────────────────────────────────────────────────┐   ║
║  │  Enable Ask button                          [toggle] │   ║
║  │  Turning ON will auto-index emails, create          │   ║
║  │  an agent, and generate an embed script             │   ║
║  └──────────────────────────────────────────────────────┘   ║
╚══════════════════════════════════════════════════════════════╝
```

### Step 5 · Click the Toggle to Enable

1. Click the **toggle** on the right side of the "Enable Ask button" row
2. The toggle turns **violet/purple** = ON

> **This single click triggers all of the following automatically:**
> - Indexes all project emails into the vector store
> - Creates an Orbit Data Source: `"{Project Name} (Pulse)"`
> - Creates an Orbit Agent: `"{Project Name} Agent"` with search tool
> - Generates an API key for the embed script

3. While running, a progress banner appears:
   ```
   ⟳  Setting up… indexing emails, creating agent, generating API key
   ```
4. After 5–30 seconds, a success toast appears:
   ```
   ✅ Agent ready! Indexed 113 emails.
   ```

### Step 6 · What You See After Setup

The card now shows the complete configuration — everything already filled in:

```
✅ Enable Ask button                              [●  ON]
   Ask button is active — powered by an Orbit agent

Orbit Agent:
  [ Gruve Pulse Agent                          ▼ ]
  Agent auto-created and linked to this project.

Button Label:
  [ Ask AI                                       ]

[ Save Agent Settings ]

─────────────────────────────────
🔑 Embed Script

API Key:
  orbit_4caf7147876c4c43b6283c20948371538078b32b15d342f0

Embed script — add to any page:
  <script
    src="http://localhost:3001/orbit-embed.js"
    data-agent-id="6b11ade5-5bda-4195-9cec-f21f603f0911"
    data-api-key="orbit_4caf7147..."
    data-api-url="http://localhost:3001"
    data-title="Ask AI"
    data-button-label="Ask AI">
  </script>

[ Rotate API Key ]
```

### Step 7 · (Optional) Customize the Button Label

1. In the **Button Label** field, change `Ask AI` to something more descriptive:
   ```
   Ask Email Agent
   ```
2. Click **Save Agent Settings** → success toast appears

### Step 8 · (Optional) Switch to a Different Agent

If you want to use a custom agent you already built in Orbit:

1. Click the **Orbit Agent** dropdown
2. Select your preferred agent from the list
3. Click **Save Agent Settings**

> The Pulse data source must be linked in that agent's `source_ids`. Go to Orbit → Agents → edit the agent → select the `"{Project} (Pulse)"` data source.

---

## PHASE 3 — Test the Ask Button

### Step 9 · Locate the Ask Button

After enabling, look at the **bottom-right corner** of the page — a floating button appears:

- **Agent configured:** `✨ Ask Email Agent` (sparkles icon + your label)
- **Agent NOT configured:** `💬 Ask AI` — clicking this automatically redirects you to Settings → scrolls to the Ask Agent section so you can set it up

### Step 10 · Click and Ask a Question

1. Click **`✨ Ask Email Agent`**
2. A **chat panel slides in from the right** side of the screen
3. Type a question in the input box at the bottom:
   ```
   What are the most urgent issues in this project?
   ```
4. Press **Enter** — the response **streams in real-time** (tokens appear one by one)
5. The agent searches your indexed emails and answers based on actual email content

**Try these sample questions:**
```
Who sent the most emails this week?
What recurring risks appear in the email threads?
Summarize the top 3 signals from recent communications.
Are there any escalations or urgent items?
What is the overall health trend of this project?
```

### Step 11 · Verify It's Using Your Email Data

- The response should reference real content from your project's emails
- If answers seem generic: click **"Index emails"** (small button in chat panel header → top-right) to re-index
- If Qdrant is not running: the response still works but uses inline context (less accurate)

---

## PHASE 4 — Embed the Agent on an External Website

### Step 12 · Copy the Embed Script

1. Go to Pulse → project → **Settings** → scroll to **Ask Agent — Orbit Integration**
2. Copy the `<script>` tag shown in the Embed Script section

### Step 13 · Create a Test HTML Page

Create a file called `test-embed.html` on your computer:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Embed Widget Test</title>
  <style>
    body { font-family: sans-serif; max-width: 800px; margin: 60px auto; padding: 0 20px; }
    h1 { color: #1a1a2e; }
    p { line-height: 1.6; color: #555; }
  </style>
</head>
<body>
  <h1>My Project Dashboard</h1>
  <p>This page has an embedded Orbit agent. Look for the floating button in the bottom-right corner.</p>

  <!-- Paste your copied embed script here -->
  <script
    src="http://localhost:3001/orbit-embed.js"
    data-agent-id="YOUR_AGENT_ID_HERE"
    data-api-key="orbit_YOUR_KEY_HERE"
    data-api-url="http://localhost:3001"
    data-title="Ask Email Agent"
    data-button-label="Ask Email Agent">
  </script>
</body>
</html>
```

### Step 14 · Open and Test

1. Open `test-embed.html` in your browser (double-click or drag into Chrome/Edge)
2. A floating button appears in the **bottom-right corner**:
   - With `data-button-label` set → pill-shaped button with text
   - Without label → circular icon button
3. Click it → chat popup opens
4. Ask: *"What are the key issues in this project?"*
5. Agent responds using your Pulse email data

> **CORS note:** If the page is opened from `file://` and you see a CORS error, serve it locally:
> ```bash
> npx serve .
> # Then open: http://localhost:3000/test-embed.html
> ```

---

## What Happens Under the Hood

When a user asks a question through the embed widget or Ask button:

```
1. User types: "What are the urgent emails?"
        ↓
2. embed widget or Ask button sends:
   POST /api/public/orbit/chat/stream
   Header: X-Api-Key: orbit_xxxx
   Body: { agent_id: "...", message: "..." }
        ↓
3. API validates key → loads orbit_agents row
   → source_ids: ["pulse_src_6d9072d3..."]
        ↓
4. API resolves collection names from orbit_data_sources:
   ["pulse_6d9072d3-ec46-4fce-9010-a72e43f75229"]
        ↓
5. AI Service searches Qdrant (all linked collections)
        ↓
6. LLM synthesizes answer from search results
        ↓
7. Streams response token-by-token → user sees it appear live
```

---

## Quick Reference

| What | Where |
|------|-------|
| Enable Ask button + auto-setup | Pulse → Project → Settings → scroll to bottom → "Ask Agent — Orbit Integration" → toggle ON |
| Re-index emails | Open chat panel (click Ask button) → "Index emails" button in chat panel header (top-right corner) |
| Change button label | Settings → Ask Agent card → Button Label → Save |
| Rotate API key | Settings → Ask Agent card → "Rotate API Key" button |
| Copy embed script | Settings → Ask Agent card → Embed Script section |
| View agent in Orbit | Orbit → Agents tab → find "{Project} Agent" |
| View data source in Orbit | Orbit → Data Sources tab → find "{Project} (Pulse)" |
| Ask button redirects to setup | Clicking Ask button when agent not configured → auto-redirects to Settings → Ask Agent section |

---

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| Toggle turns ON but nothing happens | AI service not running | Check http://localhost:8001/health; restart Python service |
| "Setup failed — check AI service" toast | AI service unreachable | Start AI service: `cd apps/ai-service && uvicorn app.main:app --port 8001` |
| Ask button not visible anywhere | Toggle is OFF | Settings → Ask Agent card → toggle ON |
| Ask button shows `💬` not `✨` | Agent not configured | Clicking it will auto-redirect to Settings to set up |
| Agent returns no email data | Emails not indexed or wrong collection | Re-index: click Ask button → "Index emails" in chat panel header |
| Embed widget button not appearing | Script not loading | Check browser console for 404; ensure localhost:3001 is running |
| Embed CORS error | Opened from `file://` | Serve with `npx serve .` instead |
| "Vector store unavailable" | Qdrant not running | Start Qdrant on port 6333; chat still works (inline fallback) |
| Want to use a different agent | Auto-created agent not preferred | Settings → Orbit Agent dropdown → select different agent → Save |

---

## API Endpoints Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/pulse/projects/:id/enable-ask-agent` | **One-click setup** — index + create source + create agent + generate key |
| `GET` | `/v1/pulse/projects/:id/agent-settings` | Get current Ask button config |
| `PATCH` | `/v1/pulse/projects/:id/agent-settings` | Save agent settings (label, toggle, agent ID) |
| `POST` | `/v1/pulse/projects/:id/generate-agent-key` | Rotate API key |
| `GET` | `/v1/pulse/orbit-agents` | List active Orbit agents for dropdown |
| `POST` | `/api/public/orbit/chat/stream` | Stream chat (used by embed + Ask button) — auth via `X-Api-Key` |

---

## Verified Test Results (2026-03-25)

```
✅ POST /v1/pulse/projects/:id/enable-ask-agent
   → { success: true, indexed: 113, agent_id: "6b11ade5-...",
       agent_name: "xxx Agent", source_id: "pulse_src_...",
       api_key: "orbit_4caf71...", key_id: "b0973418-..." }

✅ Auto-created agent visible in Orbit → Agents tab
✅ Auto-created data source visible in Orbit → Data Sources tab (type: pulse)
✅ Ask button redirects to Settings if agent not configured
✅ POST /api/public/orbit/chat/stream → streams answer from email data
✅ Embed script works from external HTML file
```
