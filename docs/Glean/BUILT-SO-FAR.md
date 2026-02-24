# Glean Enterprise AI Platform — What's Built (Phase 1)

> **Last updated:** February 2026
> This document captures everything implemented so far across the Node API, Python AI service, SQLite database, and Next.js frontend.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Database Schema](#2-database-schema)
3. [API Endpoints (Node / Hono)](#3-api-endpoints-node--hono)
4. [AI Service Endpoints (Python / FastAPI)](#4-ai-service-endpoints-python--fastapi)
5. [Frontend Tabs & Features](#5-frontend-tabs--features)
6. [Data Source Connectors](#6-data-source-connectors)
7. [Search & Ask (RAG)](#7-search--ask-rag)
8. [Agents](#8-agents)
9. [Workflows](#9-workflows)
10. [Knowledge Base Articles](#10-knowledge-base-articles)
11. [Analytics Dashboard](#11-analytics-dashboard)
12. [Auto-Sync Scheduler](#12-auto-sync-scheduler)
13. [Key Files Reference](#13-key-files-reference)
14. [Pending & Upcoming Work](#14-pending--upcoming-work)

---

## 1. Architecture Overview

```
Browser (Next.js)
      │
      ▼
Node API  (apps/api — Hono)          ← auth, DB reads/writes, job tracking
      │
      ▼
AI Service (apps/ai-service — FastAPI) ← embeddings, vector search, LLM calls
      │
      ▼
Qdrant Cloud                           ← vector store (one collection per user)
SQLite (better-sqlite3)                ← relational metadata
```

**Collection naming:** Every user gets one Qdrant collection named
`glean_{userId_without_hyphens}` (e.g. `glean_a1b2c3d4e5f6...`).
All their data sources, articles, and agent knowledge share this collection.

---

## 2. Database Schema

All tables live in the same SQLite database (`apps/api/data/sf2d365.db`).
Migrations run automatically on server boot via `apps/api/src/services/database.ts`.

### `glean_data_sources`
Tracks every connected data source.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | FK → users |
| `name` | TEXT | Display name |
| `source_type` | TEXT | `url` \| `text` \| `file` \| `salesforce` \| `notion` |
| `config` | TEXT | JSON blob — connector-specific credentials/settings |
| `status` | TEXT | `pending` \| `indexing` \| `indexed` \| `error` |
| `document_count` | INTEGER | Number of chunks indexed |
| `error_message` | TEXT | Set when status = error |
| `collection_name` | TEXT | Qdrant collection used |
| `last_synced_at` | TEXT | ISO datetime |
| `sync_schedule` | TEXT | `none` \| `daily` \| `weekly` (added via ALTER) |
| `next_sync_at` | TEXT | ISO datetime of next scheduled sync (added via ALTER) |
| `created_at` | TEXT | Auto |
| `updated_at` | TEXT | Auto |

### `glean_indexing_jobs`
Async job tracking for each indexing run.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | FK → users |
| `source_id` | TEXT | FK → glean_data_sources |
| `status` | TEXT | `queued` \| `processing` \| `completed` \| `failed` |
| `progress` | INTEGER | 0–100 |
| `total_chunks` | INTEGER | |
| `processed_chunks` | INTEGER | |
| `error_message` | TEXT | |
| `started_at` | TEXT | |
| `completed_at` | TEXT | |
| `created_at` | TEXT | Auto |

### `glean_agents`
User-defined AI agents.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | |
| `name` | TEXT | |
| `description` | TEXT | |
| `instructions` | TEXT | System prompt for the agent |
| `status` | TEXT | `active` \| `draft` |
| `created_at` / `updated_at` | TEXT | |

### `glean_agent_runs`
Execution log for each agent conversation turn.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | |
| `agent_id` | TEXT | FK → glean_agents |
| `input` | TEXT | User message |
| `output` | TEXT | Agent answer |
| `steps` | TEXT | JSON array of reasoning steps |
| `sources_used` | TEXT | JSON array of source IDs |
| `status` | TEXT | `running` \| `completed` \| `failed` |
| `error_message` | TEXT | |
| `started_at` / `completed_at` | TEXT | |
| `created_at` | TEXT | |

### `glean_workflows`
User-defined multi-step automated workflows.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | |
| `name` | TEXT | |
| `description` | TEXT | |
| `trigger_type` | TEXT | `manual` |
| `steps` | TEXT | JSON array of step configs |
| `status` | TEXT | `active` \| `draft` |
| `webhook_secret` | TEXT | When set, workflow can be triggered via `POST .../webhook` |
| `schedule_type` | TEXT | `none` \| `hourly` \| `daily` \| `weekly` |
| `schedule_time` | TEXT | `HH:mm` for daily/weekly (e.g. `09:00`) |
| `next_run_at` | TEXT | Next scheduled run (SQLite datetime) |
| `created_at` / `updated_at` | TEXT | |

### `glean_workflow_runs`
Execution log per workflow run.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | |
| `workflow_id` | TEXT | FK → glean_workflows |
| `trigger_input` | TEXT | Free-text input to workflow |
| `step_outputs` | TEXT | JSON array of per-step results |
| `status` | TEXT | `running` \| `completed` \| `failed` |
| `error_message` | TEXT | |
| `started_at` / `completed_at` | TEXT | |
| `created_at` | TEXT | |

### `glean_articles`
Knowledge Base articles (manually written or AI-generated).

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | |
| `title` | TEXT | |
| `content` | TEXT | Markdown body |
| `tags` | TEXT | JSON string array |
| `status` | TEXT | `draft` \| `published` |
| `vector_indexed` | INTEGER | 1 = indexed in Qdrant |
| `created_at` / `updated_at` | TEXT | |

### `glean_search_logs`
Fire-and-forget analytics — every search is logged.

| Column | Type | Notes |
|--------|------|-------|
| `id` | TEXT PK | UUID |
| `user_id` | TEXT | |
| `query` | TEXT | |
| `result_count` | INTEGER | |
| `created_at` | TEXT | |

---

## 3. API Endpoints (Node / Hono)

File: `apps/api/src/routes/glean.ts`
Registered in: `apps/api/src/index.ts`
All endpoints require `authMiddleware` (JWT session).

### Data Sources

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/glean/data-sources` | List all sources for current user |
| `POST` | `/api/glean/data-sources` | Create source + trigger background indexing |
| `PATCH` | `/api/glean/data-sources/:id` | Update `sync_schedule` (none/daily/weekly) |
| `DELETE` | `/api/glean/data-sources/:id` | Delete source + its jobs |

**POST body:**
```json
{
  "name": "My Source",
  "source_type": "url | text | file | salesforce | notion",
  "config": { ... }
}
```

**Config shapes per type:**
- `url` → `{ url: "https://..." }`
- `text` → `{ content: "plain text..." }`
- `file` → `{ filename: "doc.pdf", content_base64: "..." }`
- `salesforce` → `{ org_id, objects: JSON.stringify(string[]), field_names_by_object?: { [objectApiName]: string[] } }`
- `notion` → `{ api_key, page_url }` or `{ api_key, database_url }`

### Indexing Jobs

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/glean/jobs` | List last 50 jobs for user |
| `GET` | `/api/glean/jobs/:jobId` | Get single job status |

### Search & Ask

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/glean/search` | Semantic search (returns ranked passages) |
| `POST` | `/api/glean/ask` | RAG Q&A with multi-turn history + suggestions |

**POST /api/glean/search body:**
```json
{ "query": "...", "limit": 10 }
```

**POST /api/glean/ask body:**
```json
{
  "query": "What is our refund policy?",
  "limit": 6,
  "history": [
    { "question": "previous question", "answer": "previous answer" }
  ]
}
```

**POST /api/glean/ask response:**
```json
{
  "answer": "Based on your data sources...",
  "sources": ["source-id-1", "source-id-2"],
  "chunks": [ { "content": "...", "source_name": "...", "score": 0.87 } ],
  "suggestions": ["What about returns?", "How long does processing take?", "..."]
}
```

### Agents

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/glean/agents` | List agents |
| `POST` | `/api/glean/agents` | Create agent |
| `PUT` | `/api/glean/agents/:id` | Update agent |
| `DELETE` | `/api/glean/agents/:id` | Delete agent + run history |
| `GET` | `/api/glean/agents/:id/runs` | Get last 50 runs for agent |
| `POST` | `/api/glean/agents/:id/run` | Execute agent with message + history |

### Workflows

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/glean/workflows` | List workflows |
| `POST` | `/api/glean/workflows` | Create workflow |
| `PUT` | `/api/glean/workflows/:id` | Update workflow (body may include `schedule_type`, `schedule_time` for cron-style runs) |
| `DELETE` | `/api/glean/workflows/:id` | Delete workflow + run history |
| `GET` | `/api/glean/salesforce-orgs/:orgId/objects/:objectName/fields` | Auto-discover fields for field picker (from cache or describe) |
| `GET` | `/api/glean/collections` | List user's Glean collections + existence (Phase 1.6) |
| `DELETE` | `/api/glean/collections` | Delete user's Glean collection (clears all indexed data) |
| `POST` | `/api/glean/export-dataset` | Export indexed chunks (JSON) for fine-tuning or backup; body: `{ limit?: number }` |
| `POST` | `/api/glean/workspaces` | Create workspace (Phase 3) |
| `GET` | `/api/glean/workspaces` | List workspaces user is member of |
| `GET` | `/api/glean/workspaces/:id` | Get workspace + members |
| `POST` | `/api/glean/workspaces/:id/members` | Add member (admin; body: `{ user_id? }` or `{ email? }`, `{ role? }`) |
| `DELETE` | `/api/glean/workspaces/:id/members/:userId` | Remove member |
| `DELETE` | `/api/glean/workspaces/:id` | Delete workspace (owner only) |
| `POST` | `/api/glean/workflows/:id/webhook` | **Webhook trigger** — no JWT; auth via `X-Webhook-Secret` header; body: `{ input?: string }` |
| `GET` | `/api/glean/workflows/:id/runs` | Get last 20 runs |
| `POST` | `/api/glean/workflows/:id/run` | Execute workflow with input |

### Knowledge Base Articles

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/glean/articles` | List articles |
| `POST` | `/api/glean/articles` | Create article (draft) |
| `PUT` | `/api/glean/articles/:id` | Update article |
| `DELETE` | `/api/glean/articles/:id` | Delete article |
| `POST` | `/api/glean/articles/generate` | AI-generate article from topic |
| `POST` | `/api/glean/articles/:id/publish` | Publish → index into Qdrant |

### Analytics

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/glean/analytics` | Aggregated stats (sources, searches, jobs) |

---

## 4. AI Service Endpoints (Python / FastAPI)

File: `apps/ai-service/app/api/glean_routes.py`
Router prefix: `/glean`
Registered in: `apps/ai-service/app/main.py`

### `POST /glean/index`
Index pre-chunked documents into Qdrant.

```json
{
  "collection_name": "glean_abc123",
  "documents": [
    { "id": "chunk_0", "text": "...", "source_name": "My Doc", "source_id": "uuid", "source_type": "text" }
  ]
}
```
Calls `vector_store.upsert_documents()` — stores text + metadata in Qdrant.

### `POST /glean/parse-and-index`
Accept a base64-encoded file, extract text, chunk, and index.

Supported file types: `pdf`, `txt`, `md`, `markdown`, `rst`, `csv`

- PDF: tries `pypdf` first, falls back to `pdfplumber`
- **Phase 1.2 Chunking**: `ChunkingStrategy` — by_headers for markdown (split by # ## ###), recursive (1000 chars, 200 overlap) for other docs; chunk metadata (chunk_index, total_chunks, section_title) in payload

### `POST /glean/search`
Dense vector search across a user's collection.

```json
{ "collection_name": "glean_abc123", "query": "...", "limit": 10 }
```

Returns:
```json
{ "results": [{ "content": "...", "source_name": "...", "source_id": "...", "source_type": "...", "score": 0.91 }] }
```

- **Phase 1.4 Hybrid search**: When `QDRANT_HYBRID=true`, collections are created with dense + sparse vectors; search uses Qdrant Query API (prefetch + RRF fusion). Requires Qdrant 1.10+
- **Phase 1.5**: Optional Cohere reranking — when `COHERE_API_KEY` is set, top results are reranked via `rerank-english-v3.0` for improved relevance (skipped gracefully if not configured)

### `POST /glean/ask`
RAG Q&A: retrieves context, builds grounded answer with the user's LLM, generates follow-up suggestions concurrently.

```json
{
  "query": "What is the return policy?",
  "collection_name": "glean_abc123",
  "limit": 6,
  "history": [{ "question": "...", "answer": "..." }],
  "llm_provider": "openai",
  "llm_api_key": "sk-...",
  "llm_model": "gpt-4o"
}
```

Key implementation details:
- **History** is converted to alternating `user` / `assistant` messages fed to the LLM
- **Suggestions** are generated via a second LLM call running **concurrently** with the answer call (`asyncio.gather`) — zero added latency
- Deduplicates sources by `source_id`

### `POST /glean/agent/run`
Agentic RAG: search knowledge base → build grounded answer with agent's custom system prompt.

```json
{
  "message": "Summarise Q3 pipeline",
  "history": [{ "role": "user", "content": "..." }, { "role": "assistant", "content": "..." }],
  "collection_name": "glean_abc123",
  "agent_instructions": "You are a sales analyst...",
  "llm_provider": "openai",
  "llm_api_key": "sk-...",
  "llm_model": "gpt-4o"
}
```

Returns: `{ "answer": "...", "steps": [...], "sources": [...] }`

### `POST /glean/workflow/run`
Execute a multi-step workflow. Supports step types:

| Step type | Behaviour |
|-----------|-----------|
| `search` | Query vector store with `{{input}}` or prior step output |
| `transform` | LLM call with configurable prompt template (`{{steps.0.output}}` interpolation) |
| `agent` | Agent run with configurable instructions |
| `webhook` | HTTP POST to external URL with interpolated payload |

### `POST /glean/article/generate`
AI-generate a structured knowledge article from a topic, optionally grounding it in the user's indexed knowledge base.

---

## 5. Frontend Tabs & Features

File: `apps/web/src/app/(app)/glean/page.tsx`

The page has **6 tabs**:

| Tab | Route param | What's inside |
|-----|-------------|---------------|
| Search | `search` | Semantic search + Ask (RAG) mode |
| Data Sources | `sources` | Connector management, status, auto-sync |
| Agents | `agents` | Create/chat with custom AI agents |
| Workflows | `workflows` | Build and run multi-step pipelines |
| Knowledge Base | `knowledge` | Write/generate/publish articles |
| Analytics | `analytics` | Usage and indexing stats |

### Shared State
- `useApi()` hook handles auth headers + `apiFetch()` calls
- All lists fetched on tab activation via `useEffect` / tab change
- 3-second polling for jobs in `indexing` state (clears when done)

---

## 6. Data Source Connectors

Managed in `indexSource()` function inside `apps/api/src/routes/glean.ts`.

### URL
- Config: `{ url: "https://..." }`. Node API queues indexing; glean-indexer fetches the URL.
- When `FIRECRAWL_API_KEY` is set: uses Firecrawl API for JS-rendered pages (headless).
- Otherwise: simple fetch + HTML strip (static pages only).

### Plain Text
- Content from dialog textarea
- Chunked by AI service `POST /glean/parse-and-index` with `.txt` filename

### File Upload
- Base64-encoded in browser, sent to `POST /api/glean/data-sources`
- **Size limit**: 10MB default (env `GLEAN_FILE_MAX_MB`), enforced in API + AI service; returns 413 if exceeded
- Forwarded to AI service `POST /glean/parse-and-index`
- Supports: PDF, DOCX, PPTX, XLSX, HTML, CSV, TXT, MD (Phase 1.3 parsers)

### Salesforce
- Uses existing Salesforce OAuth tokens stored in DB
- **Field picker**: `GET /api/glean/salesforce-orgs/:orgId/objects/:objectName/fields` returns `{ fields: [{ name, label, type }] }` (from cached schema or live describe)
- **Add-source dialog**: collapsible "Customize fields (optional)" — per-object "Pick fields" opens a multi-select dialog; when fields are selected, only those are indexed; otherwise all fields (current behavior)
- Config: `{ org_id, objects, field_names_by_object?: { [objectApiName]: string[] } }`
- Indexer: when `field_names_by_object` has entries for an object, only those record keys are included in indexed text; empty/absent means index all fields

### Confluence
- Config: `{ base_url, email, api_token, space_keys?: string[] }` or `{ base_url, email, api_token, cql?: string }`
- Uses Confluence REST API; fetches pages by space keys or CQL, strips HTML from body.storage

### Jira
- Config: `{ base_url, email, api_token, jql?, max_results? }`
- Uses Jira REST API search with JQL; indexes issue key, summary, description, status

### HubSpot
- Config: `{ api_key, object_types?: ["contacts","companies","deals"] }`
- Uses HubSpot CRM API; indexes contacts, companies, deals (private app token)

### Notion
- Requires a Notion Internal Integration token (`secret_xxx`)
- **Page mode** (`page_url`): index single page + child pages recursively
- **Database mode** (`database_url`): index all pages in a database (sub-page discovery)
- Fetches page title via `GET https://api.notion.com/v1/pages/{pageId}`
- Recursively fetches block children up to **depth 4** (`GET /v1/blocks/{id}/children`)
- Extracts `rich_text[].plain_text` from all block types
- Handles nested `child_page` blocks (recurses into sub-pages)
- Assembles `# {Title}\n\n{body text}` and indexes as a single document

### Config Storage
All connector configs (including tokens/credentials) are stored in the `config` column of `glean_data_sources` **encrypted at rest** (AES-256-GCM using `ENCRYPTION_KEY`). Plaintext configs from before encryption are still readable (backward compatible). Helper: `apps/api/src/utils/glean-config.ts`.

---

## 7. Search & Ask (RAG)

### Permission-aware retrieval (ACL filtering)
- All Glean search paths (search, ask, agent, workflow, article generation) accept optional `filter_payload`.
- Format: `{"source_ids": ["id1", "id2"]}` — restricts results to chunks from those source IDs.
- When Phase 3 workspaces exist, the Node API will compute `allowed_source_ids` from user/workspace membership and pass `filter_payload: { source_ids: allowed_source_ids }` to the AI service.

### Search Mode (tab: Search)
- Text input → `POST /api/glean/search`
- Results rendered as cards: snippet, source name, type icon, relevance score badge
- Empty state when no sources indexed yet

### Ask Mode (tab: Search — toggle)
- Toggle between "Search" and "Ask" modes with a pill button
- **Multi-turn conversation**: full history passed on each request
- Conversation thread UI:
  - User messages: right-aligned blue bubble
  - AI answers: left-aligned card with source list + expandable passages
- **Follow-up suggestions**: 3 clickable question chips below latest AI answer
  - Clicking a chip auto-submits that question with full conversation context
- **"New conversation"** button resets history
- Switching mode clears conversation history

---

## 8. Agents

### What an Agent is
An agent has a **name**, **description**, and **system instructions** (its custom persona/role).
When you chat with it, it:
1. Searches your indexed knowledge base (Qdrant) for relevant context
2. Injects context into its system prompt
3. Generates a grounded answer using your configured LLM
4. Returns the answer, reasoning steps, and source IDs

### UI Flow
- **Agents list view**: cards showing name, description, status badge, run count
- **Create Agent dialog**: name + description + instructions textarea
- **Agent chat view**: click an agent → full chat interface
  - Message input + send button
  - Chat history (user bubbles + agent answer cards)
  - Expandable reasoning steps (collapsible)
  - Source citations
  - Run history sidebar (last 10 runs, click to review)

---

## 9. Workflows

### What a Workflow is
A workflow is an ordered list of **steps** that execute sequentially.
Each step receives the output of the previous step (or the initial trigger input).

### Step Types

| Type | What it does |
|------|-------------|
| `search` | Vector search in your knowledge base with a query (supports `{{input}}` template) |
| `transform` | LLM call with a custom prompt (supports `{{steps.N.output}}` interpolation) |
| `agent` | Runs an agent with a message derived from prior steps |
| `webhook` | HTTP POST to an external URL with a configurable JSON payload |

### UI Flow
- **Workflow list view**: cards with name, status, step count, last run info
- **Create workflow dialog**: name + description
- **Workflow editor**: add/remove/reorder steps with step-type selector and config fields per type
- **Run modal**: provide trigger input text → executes → shows per-step output + final output
- **Run history**: last 20 runs per workflow, click to expand step outputs

---

## 10. Knowledge Base Articles

### What it is
A structured store of markdown articles that can be:
- Written manually in the editor
- AI-generated from a topic (optionally grounded in your indexed sources)
- Published → automatically indexed into Qdrant so they appear in Search and Ask results

### UI Flow
- **Articles list**: cards with title, tags, status badge (`draft` / `published`), word count
- **Create/Edit dialog**:
  - Title input
  - Tag input (comma-separated)
  - Markdown editor (textarea)
  - "AI Generate" button → enter a topic → fills title + content
- **Publish button**: sends article content to AI service for indexing, marks as `published + vector_indexed`
- Published articles are searchable via the Search and Ask tabs

---

## 11. Analytics Dashboard

Tab shows aggregated statistics pulled from `GET /api/glean/analytics`:

### Sources Panel
- Total sources, breakdown by status (indexed / indexing / error / pending)
- Total chunks indexed across all sources
- Sources by type (URL, text, file, Salesforce, Notion) with chunk counts

### Platform Panel
- Agent count, Workflow count
- Article count, Published article count

### Search Activity Panel
- Queries in last 24h / 7d / 30d
- Daily search volume chart (last 30 days, bar chart using CSS-only bars)
- Top queries table (query, count, avg results)

### Recent Jobs Panel
- Last 10 indexing jobs with source name, type, status, chunks processed, timing

---

## 12. Auto-Sync Scheduler

File: `apps/api/src/routes/glean.ts` (exported) + `apps/api/src/index.ts` (called on boot)

```
startGleanScheduler()
  ├── runs immediately on server boot (catches missed syncs)
  └── repeats every 15 minutes
        └── SELECT sources WHERE sync_schedule != 'none'
                                AND next_sync_at <= NOW()
                                AND status != 'indexing'
              └── for each due source:
                    ├── SET status = 'indexing'
                    ├── INSERT new indexing job
                    └── call indexSource() (fire-and-forget)
```

### Schedule Options
Each data source card has a pill toggle: **Off / Daily / Weekly**

`PATCH /api/glean/data-sources/:id` with `{ sync_schedule: "none" | "daily" | "weekly" }`:
- `daily` → `next_sync_at = now + 24h`
- `weekly` → `next_sync_at = now + 7 days`
- `none` → `next_sync_at = null`

After each successful indexing, `next_sync_at` is recalculated based on the source's current schedule.

---

## 13. Key Files Reference

| File | Role |
|------|------|
| `apps/web/src/app/(app)/glean/page.tsx` | All frontend — 6 tabs, all UI components |
| `apps/api/src/routes/glean.ts` | All Glean API routes (Hono) |
| `apps/api/src/services/database.ts` | DB migrations for all Glean tables |
| `apps/api/src/index.ts` | Route registration + `startGleanScheduler()` call |
| `apps/api/src/utils/glean-config.ts` | Encrypt/decrypt connector config at rest |
| `apps/api/src/services/glean-indexer.ts` | Core indexing logic (runGleanIndexing) |
| `apps/api/src/services/glean-indexing-queue.ts` | BullMQ queue + worker for async indexing |
| `apps/ai-service/app/api/glean_routes.py` | AI service routes (FastAPI) |
| `apps/ai-service/app/main.py` | Registers glean router with `/glean` prefix |
| `apps/ai-service/app/services/vectorstore.py` | Qdrant upsert/search (shared, not Glean-specific) |
| `apps/ai-service/app/services/reranker.py` | Cohere rerank service (Phase 1.5; optional) |
| `apps/ai-service/app/services/chunking.py` | ChunkingStrategy: recursive, by_headers, fixed_size (Phase 1.2) |
| `apps/ai-service/app/services/llm_client.py` | LLM client abstraction (shared) |
| `apps/web/src/app/(app)/layout.tsx` | Sidebar nav — Glean tab entry |

---

## 14. Pending & Upcoming Work

### Known Gaps / Quick Wins
- [x] **Connector credentials encryption** — `config` encrypted at rest (AES-256-GCM)
- [x] **URL connector** — optional Firecrawl (`FIRECRAWL_API_KEY`) for JS-rendered pages; falls back to simple fetch otherwise
- [x] **File upload size limit** — 10MB default (configurable via `GLEAN_FILE_MAX_MB`); 413 if exceeded
- [x] **Salesforce field picker** — `GET .../salesforce-orgs/:orgId/objects/:objectName/fields` returns name/label/type
- [x] **Notion sub-page discovery** — database_url support: index all pages in a Notion database; page_url still indexes single page + child pages

### Phase 1 — Foundation
- [x] **Document chunking** — ChunkingStrategy (recursive, by_headers, fixed_size) in Glean parse-and-index (Phase 1.2)

### Phase 2 — Hardening
- [x] **BullMQ async queue** — Glean indexing uses BullMQ when Redis available; falls back to direct run
- [x] **Hybrid search** — `QDRANT_HYBRID=true` enables dense + sparse (BM25-like) with RRF fusion (Phase 1.4)
- [x] **Multi-format parsing** — DOCX, PPTX, XLSX, HTML added (Phase 1.3); `app/services/parsers.py`
- [x] **Collection management APIs** — GET/DELETE /api/glean/collections (Phase 1.6)
- [x] **Reranking** — Cohere rerank-english-v3.0 (Phase 1.5; optional via `COHERE_API_KEY`)
- [x] **Permission-aware retrieval** — filter support: `glean_search_points` accepts `filter_payload` (e.g. `{"source_ids": ["id1","id2"]}`); search/ask/agent/workflow/article-generate all pass it through. Node API can pass `filter_payload` when workspace ACL exists (no-op until Phase 3 workspaces)
- [x] **Webhook triggers** — `POST /api/glean/workflows/:id/webhook` with `X-Webhook-Secret`; enable via `PATCH .../webhook`
- [x] **Schedule triggers** — workflows run on `hourly` / `daily` / `weekly` via `PUT` (schedule_type, schedule_time)
- [x] **More connectors** — Confluence (space_keys/CQL), Jira (JQL), HubSpot (contacts/companies/deals)

### Phase 3 — Enterprise
- [x] **Workspaces schema** — `glean_workspaces`, `glean_workspace_members` (roles: admin, member, viewer)
- [x] **Workspace APIs** — create, list, get, add/remove members, delete workspace
- [x] **Audit log** — `glean_audit_log`; agent_run and workflow_run logged automatically
- [x] **Fine-tuning export** — `POST /api/glean/export-dataset` returns indexed chunks (JSON); AI service `POST /glean/export`

---

*Generated from code — update this document as features are added.*
