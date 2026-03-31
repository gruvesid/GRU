# Sense — Phase 6: AI Chat (Ask)

**Phase:** 6 of 8
**Name:** AI Chat — Natural Language Queries Over Your Data (RAG)
**Status:** Planned
**Depends on:** Phase 3 (vector indexing in Qdrant)

---

## Goal

Every Sense project gets an AI "Ask" button — identical in spirit to Pulse's chat, but answering questions about the user's structured data. Ask "How many customers signed up last month?", "Which products have the highest return rate?", or "What's the average deal size by region?" The AI retrieves relevant records from Qdrant, queries the DB if needed, and returns a natural language answer with data evidence.

---

## Deliverables

- [ ] `apps/ai-service/app/api/sense_routes.py` — `/sense/chat` endpoint
- [ ] `apps/api/src/routes/sense.ts` — `POST /projects/:id/chat` + `POST /projects/:id/index`
- [ ] RAG pipeline: query → Qdrant semantic search → DB aggregate query → LLM answer
- [ ] Suggested questions generated from schema after first sync
- [ ] Chat panel component (right-side slide-in, same pattern as Pulse)
- [ ] Chat history persisted in `localStorage` per project
- [ ] "Ask" button visible on project detail page header

---

## 1. Chat Architecture

```
User question
     │
     ▼
Node.js POST /v1/sense/projects/:id/chat
     │
     ├──► Qdrant semantic search (top-10 relevant records)
     │         Collection: sense_{projectId}
     │
     ├──► Schema context (table names, column descriptions, relationships)
     │
     └──► Python AI service POST /sense/chat
               │
               ├── Classify question type:
               │     LOOKUP   → "What is X?" → search Qdrant results
               │     AGGREGATE → "How many?" "What's the total?" → generate SQL
               │     EXPLORE  → "Tell me about..." → synthesize from context
               │
               ├── If AGGREGATE: generate SQLite json_extract() query
               │     → Execute query in Node.js → pass result back to AI
               │
               └── Generate natural language answer with evidence
```

---

## 2. Python Endpoint

**`apps/ai-service/app/api/sense_routes.py`**

```python
class SenseChatRequest(BaseModel):
    project_id: str
    project_name: str
    question: str
    schema_context: List[dict]       # tables + columns + descriptions
    qdrant_results: List[dict]       # top-10 records from semantic search
    relationships: List[dict]        # detected relationships
    conversation_history: List[dict] # [{ role, content }] last 6 messages

class SenseChatResponse(BaseModel):
    answer: str
    evidence: List[dict]             # records used as evidence
    query_type: str                  # lookup | aggregate | explore
    suggested_sql: Optional[str]     # if aggregate: the SQL it wants to run
    needs_sql: bool                  # True if an aggregate query would improve the answer

@router.post("/chat")
async def sense_chat(request: SenseChatRequest):
    system_prompt = f"""
    You are a data intelligence assistant for "{request.project_name}".

    You help users understand their data by answering questions in plain English.

    Available tables and schema:
    {json.dumps(request.schema_context, indent=2)}

    Relationships:
    {json.dumps(request.relationships, indent=2)}

    Rules:
    1. For COUNT, SUM, AVG, MAX, MIN questions: classify as "aggregate" and provide
       a SQLite query using json_extract(data, '$.column_name') syntax.
       The table is always "sense_records" with a WHERE table_id = '<id>' clause.
    2. For lookup questions: use the Qdrant results as evidence.
    3. For exploratory questions: synthesize from schema + Qdrant context.
    4. Always cite which table and column your answer comes from.
    5. Keep answers concise — 2-4 sentences max for simple questions.
    6. If you cannot answer from the available context, say so clearly.

    Qdrant search results (most relevant records):
    {json.dumps(request.qdrant_results[:5], indent=2)}

    Conversation history:
    {json.dumps(request.conversation_history[-6:], indent=2)}
    """

    user_message = f"Question: {request.question}"

    result = await llm_chat_completion(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message}
        ],
        temperature=0.3,
        response_format="json"  # Force JSON response
    )

    parsed = parse_json_response(result)

    return SenseChatResponse(
        answer=parsed.get("answer", ""),
        evidence=parsed.get("evidence", []),
        query_type=parsed.get("query_type", "explore"),
        suggested_sql=parsed.get("suggested_sql"),
        needs_sql=parsed.get("needs_sql", False)
    )

@router.post("/generate-insight")
async def sense_generate_insight(request: dict):
    """Single-component insight generation for dashboard components."""
    prompt_template = request.get("prompt", "Summarize this data")
    records = request.get("sample_records", [])
    count = request.get("record_count", 0)

    prompt = f"""
    Task: {prompt_template}
    Total records: {count}
    Sample data: {json.dumps(records[:5], indent=2)}

    Write a 2-3 sentence business insight. Be specific and data-driven. No fluff.
    Return JSON: {{ "insight": "..." }}
    """
    result = await llm_chat_completion(prompt, temperature=0.3)
    return parse_json_response(result)

@router.post("/suggested-questions")
async def sense_suggested_questions(request: dict):
    """Generate 5 suggested questions based on schema."""
    schema = request.get("schema", [])
    project_name = request.get("project_name", "this data")

    prompt = f"""
    Given this data schema for "{project_name}":
    {json.dumps(schema, indent=2)}

    Generate 5 interesting business questions a user might want to ask.
    Make them specific, answerable from the data, and business-relevant.
    Return JSON: {{ "questions": ["...", "...", "...", "...", "..."] }}
    """
    result = await llm_chat_completion(prompt, temperature=0.5)
    return parse_json_response(result)
```

---

## 3. Node.js Chat Route

**`apps/api/src/routes/sense.ts`** — chat handler:

```typescript
sense.post('/v1/sense/projects/:id/chat', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const { question, history } = await c.req.json() as {
    question: string;
    history: { role: string; content: string }[];
  };

  // Validate project ownership
  const project = await getProject(id, user.id);
  if (!project) return c.json({ error: 'Not found' }, 404);

  // 1. Semantic search in Qdrant
  const collectionName = `sense_${id.replace(/-/g, '').slice(0, 12)}`;
  let qdrantResults: unknown[] = [];
  try {
    const embedding = await getEmbedding(question);
    const searchResult = await qdrantClient.search(collectionName, {
      vector: embedding,
      limit: 10,
      with_payload: true,
    });
    qdrantResults = searchResult.map((r) => r.payload);
  } catch {
    // Qdrant not indexed yet — continue with schema-only context
  }

  // 2. Load schema context
  const tables = await query(
    `SELECT st.id, st.name, st.display_name, st.description, st.row_count,
            json_group_array(json_object(
              'name', sc.name, 'display_name', sc.display_name,
              'data_type', sc.data_type, 'description', sc.description
            )) as columns
     FROM sense_tables st
     JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.project_id = ?
     GROUP BY st.id`,
    [id]
  );

  const relationships = await query(
    `SELECT st1.name as from_table, sc1.name as from_col,
            st2.name as to_table, sc2.name as to_col
     FROM sense_relationships sr
     JOIN sense_tables st1 ON st1.id = sr.from_table_id
     JOIN sense_columns sc1 ON sc1.id = sr.from_column_id
     JOIN sense_tables st2 ON st2.id = sr.to_table_id
     JOIN sense_columns sc2 ON sc2.id = sr.to_column_id
     WHERE sr.project_id = ?`,
    [id]
  );

  const schemaContext = (tables.rows as any[]).map((t) => ({
    id: t.id,
    name: t.name,
    display_name: t.display_name ?? t.name,
    description: t.description ?? '',
    row_count: t.row_count,
    columns: JSON.parse(t.columns),
  }));

  // 3. Call Python AI service
  const aiRes = await fetch(`${AI_SERVICE_URL}/sense/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_id: id,
      project_name: project.name,
      question,
      schema_context: schemaContext,
      qdrant_results: qdrantResults,
      relationships: relationships.rows,
      conversation_history: history ?? [],
    }),
  });

  const aiData = await aiRes.json();

  // 4. If AI wants an aggregate SQL query, execute it
  let sqlResult: unknown = null;
  if (aiData.needs_sql && aiData.suggested_sql) {
    try {
      // Safety: only allow SELECT, no DROP/DELETE/UPDATE
      const safeSql = aiData.suggested_sql.trim();
      if (/^SELECT/i.test(safeSql) && !/DROP|DELETE|UPDATE|INSERT|CREATE/i.test(safeSql)) {
        const result = await query(safeSql, []);
        sqlResult = result.rows;
      }
    } catch (e) {
      console.warn('[sense-chat] SQL execution failed:', e);
    }
  }

  // 5. If SQL ran, get final answer from AI with the actual data
  let finalAnswer = aiData.answer;
  if (sqlResult) {
    const refinedRes = await fetch(`${AI_SERVICE_URL}/sense/chat/refine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        original_answer: aiData.answer,
        sql_result: sqlResult,
      }),
    });
    const refined = await refinedRes.json();
    finalAnswer = refined.answer ?? aiData.answer;
  }

  return c.json({
    answer: finalAnswer,
    evidence: aiData.evidence ?? [],
    queryType: aiData.query_type,
    sqlResult,
  });
});

// GET suggested questions for a project
sense.get('/v1/sense/projects/:id/chat/suggestions', async (c) => {
  const id = c.req.param('id');
  const tables = await query(
    `SELECT st.name, st.display_name, st.description,
            json_group_array(sc.name) as column_names
     FROM sense_tables st
     JOIN sense_columns sc ON sc.table_id = st.id
     WHERE st.project_id = ? GROUP BY st.id LIMIT 5`,
    [id]
  );
  if (!tables.rows.length) return c.json({ questions: [] });

  const res = await fetch(`${AI_SERVICE_URL}/sense/suggested-questions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ schema: tables.rows, project_name: 'your data' }),
  });
  const data = await res.json();
  return c.json({ questions: data.questions ?? [] });
});
```

---

## 4. Chat Panel UI

**`apps/web/src/components/sense/SenseChatPanel.tsx`**

Same pattern as Pulse AI chat panel:

```tsx
'use client';

import { useState, useEffect, useRef } from 'react';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Sparkles, X, Send, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

interface Message { role: 'user' | 'assistant'; content: string; }

export function SenseChatPanel({ projectId, projectName, onClose }: Props) {
  const api = useApi();
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const s = localStorage.getItem(`sense_chat_${projectId}`);
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load suggested questions
  useEffect(() => {
    if (messages.length > 0) return;
    api.get(`/v1/sense/projects/${projectId}/chat/suggestions`)
      .then(r => r.json())
      .then(d => setSuggestions(d.questions ?? []))
      .catch(() => {});
  }, [projectId]);

  // Persist messages
  useEffect(() => {
    try { localStorage.setItem(`sense_chat_${projectId}`, JSON.stringify(messages.slice(-30))); }
    catch {}
  }, [messages, projectId]);

  // Auto-scroll
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const handleSend = async (text = query) => {
    if (!text.trim() || loading) return;
    const userMsg: Message = { role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setQuery('');
    setLoading(true);

    try {
      const res = await api.post(`/v1/sense/projects/${projectId}/chat`, {
        question: text,
        history: messages.slice(-6),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: 'assistant', content: data.answer }]);
    } catch (e) {
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: 'Sorry — I had trouble answering that. Please try again.',
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed right-0 top-0 bottom-0 w-[420px] bg-background border-l shadow-2xl flex flex-col z-50">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-500" />
          <span className="font-semibold text-sm">Ask about {projectName}</span>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose}><X className="h-4 w-4" /></Button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && suggestions.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground font-medium">Suggested questions:</p>
            {suggestions.map((q, i) => (
              <button
                key={i}
                onClick={() => handleSend(q)}
                className="w-full text-left text-sm px-3 py-2 rounded-lg border hover:bg-muted/50 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
              msg.role === 'user'
                ? 'bg-primary text-primary-foreground rounded-br-sm'
                : 'bg-muted rounded-bl-sm'
            }`}>
              <ReactMarkdown className="prose prose-sm dark:prose-invert max-w-none">
                {msg.content}
              </ReactMarkdown>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-2xl rounded-bl-sm px-4 py-2.5">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t bg-muted/20">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
            placeholder="Ask anything about your data…"
            disabled={loading}
            className="flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <Button size="icon" onClick={() => handleSend()} disabled={!query.trim() || loading}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mt-1.5 text-center">
          Answers generated from your connected data
        </p>
      </div>
    </div>
  );
}
```

**"Ask" button in project detail header:**
```tsx
<Button
  variant="outline"
  size="sm"
  onClick={() => setChatOpen(true)}
  className="gap-1.5"
>
  <Sparkles className="h-3.5 w-3.5 text-violet-500" />
  Ask
</Button>

{chatOpen && (
  <SenseChatPanel
    projectId={id}
    projectName={project.name}
    onClose={() => setChatOpen(false)}
  />
)}
```

---

## 5. SQL Safety Layer

The AI can request aggregate SQL queries. Before execution, apply strict safety checks:

```typescript
function isSafeQuery(sql: string): boolean {
  const normalized = sql.trim().toUpperCase();
  // Must start with SELECT
  if (!normalized.startsWith('SELECT')) return false;
  // Must not contain any mutation keywords
  const forbidden = ['DROP', 'DELETE', 'UPDATE', 'INSERT', 'CREATE', 'ALTER',
                     'TRUNCATE', 'REPLACE', 'ATTACH', 'DETACH', 'PRAGMA'];
  if (forbidden.some((kw) => normalized.includes(kw))) return false;
  // Must reference sense_records (our safe table)
  if (!normalized.includes('SENSE_RECORDS')) return false;
  // Length limit
  if (sql.length > 2000) return false;
  return true;
}
```

---

## 6. Index Trigger

**`POST /v1/sense/projects/:id/index`** — allows manual re-indexing:

```typescript
sense.post('/v1/sense/projects/:id/index', async (c) => {
  const id = c.req.param('id');
  const project = await getProject(id, user.id);
  if (!project) return c.json({ error: 'Not found' }, 404);

  // Run async
  indexProjectRecords(id).catch(() => {});
  return c.json({ started: true });
});

sense.get('/v1/sense/projects/:id/index/status', async (c) => {
  const id = c.req.param('id');
  const total = await query('SELECT COUNT(*) as n FROM sense_records WHERE project_id = ?', [id]);
  const indexed = await query('SELECT COUNT(*) as n FROM sense_records WHERE project_id = ? AND vector_indexed = 1', [id]);
  return c.json({
    total: (total.rows[0] as any).n,
    indexed: (indexed.rows[0] as any).n,
    percent: Math.round(((indexed.rows[0] as any).n / Math.max((total.rows[0] as any).n, 1)) * 100),
  });
});
```

---

## 7. Phase 6 Completion Checklist

### Backend
- [ ] `POST /sense/chat` Python endpoint classifies questions and generates answers
- [ ] `POST /sense/chat/refine` Python endpoint incorporates SQL results into final answer
- [ ] `POST /sense/suggested-questions` returns 5 schema-based questions
- [ ] Node.js chat route: Qdrant search → schema context → AI → optional SQL → response
- [ ] SQL safety filter: only SELECT on `sense_records` allowed
- [ ] `GET /projects/:id/chat/suggestions` returns suggested questions
- [ ] `POST /projects/:id/index` triggers vector re-indexing
- [ ] `GET /projects/:id/index/status` returns indexed/total counts

### Frontend
- [ ] "Ask" button in project detail header (always visible)
- [ ] Chat panel slides in from right
- [ ] Suggested questions shown when chat is empty
- [ ] Messages stream correctly (user → loading → answer)
- [ ] Chat history persisted in localStorage per project
- [ ] Clear chat button
- [ ] Loading indicator while waiting for response
- [ ] Error state if AI service unavailable
- [ ] Close panel button works
