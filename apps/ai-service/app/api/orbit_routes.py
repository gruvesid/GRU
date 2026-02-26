"""
Orbit Enterprise AI Platform — AI service endpoints.
Provides /orbit/index, /orbit/search, and /orbit/parse-and-index using the existing vectorstore.
"""
import base64
import os
import re
import uuid
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

# ---------- Models ----------

class OrbitDocument(BaseModel):
    id: str
    text: str
    source_name: str
    source_id: str
    source_type: Optional[str] = "text"


class OrbitIndexRequest(BaseModel):
    collection_name: str
    documents: List[OrbitDocument]


class OrbitSearchRequest(BaseModel):
    collection_name: str
    query: str
    limit: int = 10
    user_id: Optional[str] = None
    filter_payload: Optional[dict] = None  # e.g. {"source_ids": ["id1","id2"]} for ACL


class OrbitParseAndIndexRequest(BaseModel):
    collection_name: str
    filename: str
    content_base64: str
    source_name: str
    source_id: str


# ---------- Helpers ----------

from app.services.chunking import chunk_for_indexing
from app.services.parsers import parse_document


# ---------- Collection Management (Phase 1.6) ----------

class OrbitCollectionDeleteRequest(BaseModel):
    collection_name: str


@router.get("/collections")
async def orbit_list_collections():
    """List Orbit-related Qdrant collection names (orbit_*)."""
    try:
        from app.services.vectorstore import vector_store
        names = vector_store.list_collection_names()
        orbit_names = [n for n in names if n.startswith("orbit_")]
        return {"collections": orbit_names}
    except Exception as e:
        logger.error(f"Orbit list collections error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class OrbitExportRequest(BaseModel):
    collection_name: str
    limit: int = 10000
    filter_payload: Optional[dict] = None  # e.g. {"source_ids": ["id1","id2"]}


@router.post("/export")
async def orbit_export(request: OrbitExportRequest):
    """Export chunks from an Orbit collection as JSON (for fine-tuning, backup, indexed data explorer)."""
    try:
        from app.services.vectorstore import vector_store, orbit_export_chunks

        name = (request.collection_name or "").strip()
        if not name.startswith("orbit_"):
            raise HTTPException(status_code=400, detail="Only orbit_* collections can be exported")
        limit = min(50000, max(1, request.limit))
        chunks = orbit_export_chunks(
            collection_name=name,
            limit=limit,
            client=vector_store._get_client(),
            filter_payload=request.filter_payload,
        )
        return {"chunks": chunks, "count": len(chunks)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Orbit export error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/collections/delete")
async def orbit_delete_collection(request: OrbitCollectionDeleteRequest):
    """Delete an Orbit collection by name. Only orbit_* collections allowed."""
    name = (request.collection_name or "").strip()
    if not name.startswith("orbit_"):
        raise HTTPException(status_code=400, detail="Only orbit_* collections can be deleted")
    try:
        from app.services.vectorstore import vector_store
        vector_store.delete_collection_by_name(name)
        return {"success": True, "deleted": name}
    except Exception as e:
        logger.error(f"Orbit delete collection error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ---------- Endpoints ----------

@router.post("/index")
async def orbit_index(request: OrbitIndexRequest):
    """Index Orbit documents into a user-specific vector collection."""
    try:
        from app.services.vectorstore import vector_store

        ids = [doc.id for doc in request.documents]
        texts = [doc.text for doc in request.documents]
        metadatas = [
            {
                "source": doc.source_name,
                "source_id": doc.source_id,
                "source_type": doc.source_type,
            }
            for doc in request.documents
        ]

        vector_store.upsert_documents(request.collection_name, ids, texts, metadatas)
        logger.info(
            f"Orbit indexed {len(request.documents)} documents into '{request.collection_name}'"
        )
        return {"success": True, "indexed": len(request.documents)}
    except Exception as e:
        logger.error(f"Orbit index error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


ORBIT_FILE_MAX_BYTES = min(
    100 * 1024 * 1024,
    int(os.environ.get("ORBIT_FILE_MAX_MB", "10")) * 1024 * 1024,
)


@router.post("/parse-and-index")
async def orbit_parse_and_index(request: OrbitParseAndIndexRequest):
    """Parse a base64-encoded file (PDF, DOCX, PPTX, XLSX, HTML, CSV, TXT, MD), chunk it, and index into Orbit collection."""
    try:
        # Decode file
        try:
            content = base64.b64decode(request.content_base64)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid base64 content")

        if len(content) > ORBIT_FILE_MAX_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File too large. Maximum size is {ORBIT_FILE_MAX_BYTES // (1024 * 1024)}MB.",
            )

        # Extract text (Phase 1.3: multi-format: PDF, DOCX, PPTX, XLSX, HTML, CSV, TXT, MD)
        text = parse_document(content, request.filename)
        if not text.strip():
            raise HTTPException(status_code=422, detail="No text could be extracted from the file")

        # Chunk (Phase 1.2: recursive/header-based strategies)
        chunk_results = chunk_for_indexing(text, filename=request.filename)
        if not chunk_results:
            raise HTTPException(status_code=422, detail="File content produced no indexable chunks")

        # Build document list
        from app.services.vectorstore import vector_store

        ids = [f"{request.source_id}_{i}" for i in range(len(chunk_results))]
        chunks = [c.text for c in chunk_results]
        metadatas = [
            {
                "source": request.source_name,
                "source_id": request.source_id,
                "source_type": "file",
                "chunk_index": c.chunk_index,
                "total_chunks": c.total_chunks,
                **({"section_title": c.section_title} if c.section_title else {}),
            }
            for c in chunk_results
        ]

        vector_store.upsert_documents(request.collection_name, ids, chunks, metadatas)
        logger.info(
            f"Orbit parse-and-index: '{request.filename}' → {len(chunk_results)} chunks "
            f"in '{request.collection_name}'"
        )
        return {"success": True, "indexed": len(chunks)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Orbit parse-and-index error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/search")
async def orbit_search(request: OrbitSearchRequest):
    """Search Orbit documents in a user-specific vector collection, returning full payload."""
    try:
        from app.config import settings
        from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE

        try:
            _qdrant_ensure_collection_http(
                request.collection_name,
                VECTOR_SIZE,
                url=settings.qdrant_url,
                api_key=settings.qdrant_api_key or None,
            )
        except Exception:
            return {"results": []}

        results = orbit_search_points(
            collection_name=request.collection_name,
            query=request.query,
            limit=request.limit,
            filter_payload=request.filter_payload,
        )

        # Phase 1.5: Optional Cohere reranking (skipped if COHERE_API_KEY not set)
        try:
            from app.services.reranker import rerank
            results = rerank(request.query, results, top_n=request.limit, text_key="content")
        except Exception:
            pass  # Graceful degradation: return original order

        return {"results": results}
    except Exception as e:
        logger.error(f"Orbit search error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ---------- Agent Run ----------

class OrbitAgentRunRequest(BaseModel):
    message: str
    history: Optional[List[dict]] = []
    collection_name: str
    agent_instructions: Optional[str] = ""
    tools: Optional[List[str]] = None  # e.g. ["search", "http", "salesforce"]
    llm_provider: str
    llm_api_key: str
    llm_model: str
    filter_payload: Optional[dict] = None
    user_id: Optional[str] = None  # for Salesforce tool
    node_api_url: Optional[str] = None
    internal_secret: Optional[str] = None
    salesforce_orgs: Optional[List[dict]] = None  # [{id, org_name}] for tool context


def _build_agent_tools(tool_names: List[str]) -> List[dict]:
    """Build OpenAI tool definitions for search and http."""
    tools = []
    if "search" in tool_names:
        tools.append({
            "type": "function",
            "function": {
                "name": "search_knowledge_base",
                "description": "Search the user's knowledge base for relevant information. Use this when you need to find facts, documentation, or context from the indexed data.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Search query string"},
                        "limit": {"type": "integer", "description": "Max results (default 6)", "default": 6},
                    },
                    "required": ["query"],
                },
            },
        })
    if "http" in tool_names:
        tools.append({
            "type": "function",
            "function": {
                "name": "http_request",
                "description": "Make an HTTP request to fetch data from an API. Use for external lookups when knowledge base doesn't have the info.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string", "description": "Full URL to request"},
                        "method": {"type": "string", "enum": ["GET", "POST", "PUT", "PATCH", "DELETE"], "default": "GET"},
                        "body": {"type": "object", "description": "JSON body for POST/PUT/PATCH"},
                    },
                    "required": ["url"],
                },
            },
        })
    if "salesforce" in tool_names:
        tools.append({
            "type": "function",
            "function": {
                "name": "salesforce_query",
                "description": "Query or manage Salesforce data. Use when the user asks about CRM records, accounts, contacts, opportunities, or other Salesforce objects.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "org_id": {"type": "string", "description": "Salesforce org UUID (from available orgs)"},
                        "action": {"type": "string", "enum": ["query", "create", "update", "delete"], "default": "query"},
                        "object": {"type": "string", "description": "Object API name (Account, Contact, Opportunity, Lead, etc.)"},
                        "soql": {"type": "string", "description": "SOQL for query action, e.g. SELECT Id,Name FROM Account LIMIT 10"},
                        "record_id": {"type": "string", "description": "Record Id for update/delete"},
                        "data": {"type": "object", "description": "Fields for create/update"},
                    },
                    "required": ["org_id", "object"],
                },
            },
        })
    return tools


async def _execute_agent_tool(
    name: str,
    args: dict,
    collection_name: str,
    filter_payload: Optional[dict],
    user_id: Optional[str] = None,
    node_api_url: Optional[str] = None,
    internal_secret: Optional[str] = None,
) -> str:
    """Execute a single tool call and return result as string."""
    import json as _json
    if name == "search_knowledge_base":
        from app.config import settings
        from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE
        query = (args.get("query") or "").strip()
        limit = int(args.get("limit") or 6)
        if not query:
            return "Error: query is required"
        try:
            _qdrant_ensure_collection_http(
                collection_name,
                VECTOR_SIZE,
                url=settings.qdrant_url,
                api_key=settings.qdrant_api_key or None,
            )
            results = orbit_search_points(
                collection_name=collection_name,
                query=query,
                limit=limit,
                filter_payload=filter_payload,
            )
            snippets = []
            for r in results:
                text = r.get("content", "")
                src = r.get("source_name", "Unknown")
                if text:
                    snippets.append(f"[{src}]\n{text[:800]}")
            return "\n\n".join(snippets) if snippets else "(no results)"
        except Exception as e:
            return f"Search error: {e}"

    if name == "http_request":
        import httpx
        url = (args.get("url") or "").strip()
        method = (args.get("method") or "GET").upper()
        body = args.get("body")
        if not url:
            return "Error: url is required"
        try:
            async with httpx.AsyncClient(timeout=30) as http:
                if method == "GET":
                    resp = await http.get(url)
                elif method == "POST":
                    resp = await http.post(url, json=body or {})
                elif method == "PUT":
                    resp = await http.put(url, json=body or {})
                elif method == "PATCH":
                    resp = await http.patch(url, json=body or {})
                elif method == "DELETE":
                    resp = await http.delete(url)
                else:
                    resp = await http.get(url)
                preview = (resp.text or "")[:3000]
                return f"HTTP {resp.status_code}\n{preview}"
        except Exception as e:
            return f"HTTP error: {e}"

    if name == "salesforce_query":
        import httpx
        if not user_id or not node_api_url or not internal_secret:
            return "Salesforce tool not configured (missing user_id, node_api_url, or internal_secret)"
        org_id = (args.get("org_id") or "").strip()
        obj = (args.get("object") or "").strip()
        action = (args.get("action") or "query").lower()
        soql = (args.get("soql") or "").strip()
        record_id = (args.get("record_id") or "").strip()
        data = args.get("data") or {}
        if not org_id or not obj:
            return "Error: org_id and object are required"
        try:
            payload = {
                "user_id": user_id,
                "org_id": org_id,
                "action": action,
                "object": obj,
                "soql": soql or None,
                "record_id": record_id or None,
                "data": _json.dumps(data) if isinstance(data, dict) else str(data),
            }
            payload = {k: v for k, v in payload.items() if v is not None}
            async with httpx.AsyncClient(timeout=30) as http:
                resp = await http.post(
                    f"{node_api_url.rstrip('/')}/api/orbit/internal/execute-salesforce",
                    json=payload,
                    headers={"X-Internal-Secret": internal_secret, "Content-Type": "application/json"},
                )
            body_res = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
            if resp.status_code == 200:
                return str(body_res.get("output", body_res))[:3000]
            return f"Salesforce error {resp.status_code}: {body_res.get('error', resp.text)[:500]}"
        except Exception as e:
            return f"Salesforce error: {e}"

    return f"Unknown tool: {name}"


@router.post("/agent/run")
async def orbit_agent_run(request: OrbitAgentRunRequest):
    """Run an Orbit agent: search the user's knowledge base, then generate a grounded answer.
    If tools are specified (e.g. ["search","http"]), uses tool-calling loop instead of search-first."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage, llm_chat_completion_with_tools

    tool_names = request.tools or []
    use_tools = bool(tool_names and any(t in ("search", "http", "salesforce") for t in tool_names))

    steps = []
    sources = []

    if use_tools:
        # Tool-calling mode: LLM decides when to search/http
        tools_def = _build_agent_tools(tool_names)
        tool_desc = []
        if "search" in tool_names:
            tool_desc.append("search_knowledge_base (search the user's knowledge base)")
        if "http" in tool_names:
            tool_desc.append("http_request (call external APIs)")
        if "salesforce" in tool_names:
            tool_desc.append("salesforce_query (query/create/update Salesforce data)")
        tool_list = ", ".join(tool_desc) if tool_desc else "search and http"
        system_prompt = (request.agent_instructions or "").strip() or (
            f"You are a helpful enterprise knowledge assistant. You have access to tools: {tool_list}. "
            "Use search when you need info from the knowledge base. Use http for external APIs. "
            "Use salesforce_query when the user asks about CRM records, accounts, leads, opportunities, etc. "
            "Answer concisely and cite sources when available."
        )
        if "salesforce" in tool_names and request.salesforce_orgs:
            org_list = " ".join([f"id={o.get('id','')} name={o.get('org_name','')}" for o in request.salesforce_orgs[:5]])
            system_prompt += f"\n\nAvailable Salesforce orgs (use org_id when calling salesforce_query): {org_list}"
        messages = [{"role": "system", "content": system_prompt}]
        for h in (request.history or []):
            role = h.get("role", "user")
            content = h.get("content", "")
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content})
        messages.append({"role": "user", "content": request.message})

        llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
        max_iterations = 8
        answer = ""
        usage_acc = [0, 0, None]  # input_tokens, output_tokens, model

        for iteration in range(max_iterations):
            steps.append({"step": "llm", "detail": f"LLM call {iteration + 1}"})
            result = await llm_chat_completion_with_tools(
                client=llm_client,
                model=request.llm_model,
                messages=messages,
                tools=tools_def,
                temperature=0.3,
                max_tokens=2048,
            )
            u = result.get("usage")
            if u:
                usage_acc[0] += u.get("input_tokens", 0)
                usage_acc[1] += u.get("output_tokens", 0)
                if u.get("model"):
                    usage_acc[2] = u["model"]
            tool_calls = result.get("tool_calls") or []
            content = result.get("content") or ""

            if not tool_calls:
                answer = content or "(No response)"
                steps.append({"step": "done", "detail": "Response generated"})
                break

            # Add assistant message with tool_calls (OpenAI format)
            assistant_msg = {"role": "assistant", "content": content or None}
            tc_list = []
            for tc in tool_calls:
                tid = getattr(tc, "id", None) or tc.get("id", "")
                fn = getattr(tc, "function", None) or tc.get("function", {})
                fname = fn.name if hasattr(fn, "name") else fn.get("name", "")
                fargs = fn.arguments if hasattr(fn, "arguments") else fn.get("arguments", "{}")
                tc_list.append({
                    "id": tid,
                    "type": "function",
                    "function": {"name": fname, "arguments": fargs},
                })
            assistant_msg["tool_calls"] = tc_list
            messages.append(assistant_msg)

            # Execute each tool and append tool results
            import json as _json
            for tc in tc_list:
                tid = tc["id"]
                fname = tc["function"]["name"]
                fargs_str = tc["function"]["arguments"]
                try:
                    fargs = _json.loads(fargs_str) if isinstance(fargs_str, str) else (fargs_str or {})
                except Exception:
                    fargs = {}
                tool_result = await _execute_agent_tool(
                    fname,
                    fargs,
                    request.collection_name,
                    request.filter_payload,
                    user_id=request.user_id,
                    node_api_url=request.node_api_url,
                    internal_secret=request.internal_secret,
                )
                if fname == "search_knowledge_base" and "Search error" not in tool_result:
                    steps.append({"step": "tool_search", "detail": f"Found {len(tool_result)} chars"})
                messages.append({
                    "role": "tool",
                    "tool_call_id": tid,
                    "content": tool_result,
                })

        usage = {
            "input_tokens": usage_acc[0],
            "output_tokens": usage_acc[1],
            "model": usage_acc[2] or request.llm_model,
        }
        return {"answer": answer, "steps": steps, "sources": list(sources), "usage": usage}

    # Legacy mode: search first, then LLM (no tool calling)
    # Use HTTP-only for Qdrant (no Python client) so we avoid client.search / client API issues
    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE

    steps.append({"step": "search", "detail": f"Searching knowledge base for: {request.message}"})
    context_chunks = []
    try:
        _qdrant_ensure_collection_http(
            request.collection_name,
            VECTOR_SIZE,
            url=settings.qdrant_url,
            api_key=settings.qdrant_api_key or None,
        )
        results = orbit_search_points(
            collection_name=request.collection_name,
            query=request.message,
            limit=4,
            filter_payload=request.filter_payload,
        )
        for r in results:
            text = r.get("content", "")
            if text:
                src = r.get("source_name", "Unknown")
                src_id = r.get("source_id", "")
                context_chunks.append({"text": text, "source": src, "source_id": src_id})
                if src_id and src_id not in sources:
                    sources.append(src_id)
        steps.append({"step": "search_done", "detail": f"Found {len(context_chunks)} relevant passages"})
    except Exception as e:
        logger.warning(f"Orbit agent search failed (continuing without context): {e}")
        steps.append({"step": "search_skipped", "detail": f"No indexed knowledge available: {e}"})

    context_text = ""
    if context_chunks:
        # Cap total context size to reduce prompt tokens and speed up LLM (max ~600 chars per chunk)
        max_chunk_chars = 600
        max_total_context_chars = 2800
        parts = []
        total = 0
        for c in context_chunks:
            text = (c["text"] or "")[:max_chunk_chars]
            if not text:
                continue
            part = f"[Source: {c['source']}]\n{text}"
            if total + len(part) > max_total_context_chars:
                part = part[: max(0, max_total_context_chars - total)]
            if part:
                parts.append(part)
                total += len(part)
            if total >= max_total_context_chars:
                break
        context_text = "\n\n".join(parts)

    system_prompt = request.agent_instructions.strip() if request.agent_instructions else (
        "You are a helpful enterprise knowledge assistant. Answer the user's question using the provided context. "
        "If the context doesn't contain enough information, say so clearly. Be concise and accurate."
    )

    if context_text:
        system_prompt += (
            "\n\n## Relevant Knowledge Base Excerpts\n\n"
            + context_text
        )

    messages = [{"role": "system", "content": system_prompt}]
    for h in (request.history or []):
        role = h.get("role", "user")
        content = h.get("content", "")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": request.message})

    steps.append({"step": "generate", "detail": "Generating response with LLM"})

    try:
        llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
        result = await llm_chat_completion_with_usage(
            client=llm_client,
            model=request.llm_model,
            messages=messages,
            temperature=0.3,
            max_tokens=1024,
        )
        answer = result["content"]
        usage = result.get("usage", {})
        steps.append({"step": "done", "detail": "Response generated", "tokens": usage})
        return {
            "answer": answer,
            "steps": steps,
            "sources": sources,
            "usage": {
                "input_tokens": usage.get("input_tokens", 0),
                "output_tokens": usage.get("output_tokens", 0),
                "model": usage.get("model") or request.llm_model,
            },
        }
    except Exception as e:
        logger.error(f"Orbit agent LLM call failed: {e}")
        raise HTTPException(status_code=500, detail=f"LLM error: {e}")


@router.post("/agent/run/stream")
async def orbit_agent_run_stream(request: OrbitAgentRunRequest):
    """Stream agent response (legacy search-then-LLM mode only). Yields SSE: step, chunk, done."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_stream

    tool_names = request.tools or []
    use_tools = bool(tool_names and any(t in ("search", "http", "salesforce") for t in tool_names))
    if use_tools:
        raise HTTPException(
            status_code=400,
            detail="Streaming not supported for tool-calling agents. Use POST /orbit/agent/run instead.",
        )

    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE

    steps = []
    sources = []
    steps.append({"step": "search", "detail": f"Searching knowledge base for: {request.message}"})

    context_chunks = []
    try:
        _qdrant_ensure_collection_http(
            request.collection_name,
            VECTOR_SIZE,
            url=settings.qdrant_url,
            api_key=settings.qdrant_api_key or None,
        )
        results = orbit_search_points(
            collection_name=request.collection_name,
            query=request.message,
            limit=4,
            filter_payload=request.filter_payload,
        )
        for r in results:
            text = r.get("content", "")
            if text:
                src = r.get("source_name", "Unknown")
                src_id = r.get("source_id", "")
                context_chunks.append({"text": text, "source": src, "source_id": src_id})
                if src_id and src_id not in sources:
                    sources.append(src_id)
        steps.append({"step": "search_done", "detail": f"Found {len(context_chunks)} relevant passages"})
    except Exception as e:
        logger.warning(f"Orbit agent search failed (continuing without context): {e}")
        steps.append({"step": "search_skipped", "detail": f"No indexed knowledge available: {e}"})

    context_text = ""
    if context_chunks:
        max_chunk_chars = 600
        max_total_context_chars = 2800
        parts = []
        total = 0
        for c in context_chunks:
            text = (c["text"] or "")[:max_chunk_chars]
            if not text:
                continue
            part = f"[Source: {c['source']}]\n{text}"
            if total + len(part) > max_total_context_chars:
                part = part[: max(0, max_total_context_chars - total)]
            if part:
                parts.append(part)
                total += len(part)
            if total >= max_total_context_chars:
                break
        context_text = "\n\n".join(parts)

    system_prompt = request.agent_instructions.strip() if request.agent_instructions else (
        "You are a helpful enterprise knowledge assistant. Answer the user's question using the provided context. "
        "If the context doesn't contain enough information, say so clearly. Be concise and accurate."
    )
    if context_text:
        system_prompt += "\n\n## Relevant Knowledge Base Excerpts\n\n" + context_text

    messages = [{"role": "system", "content": system_prompt}]
    for h in (request.history or []):
        role = h.get("role", "user")
        content = h.get("content", "")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": request.message})

    steps.append({"step": "generate", "detail": "Generating response with LLM"})

    async def event_stream():
        try:
            for s in steps:
                yield f"data: {_json.dumps({'type': 'step', 'step': s})}\n\n"
            llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
            full_content = ""
            stream_usage = {"input_tokens": 0, "output_tokens": 0, "model": request.llm_model}
            async for sse_line in llm_chat_completion_stream(
                client=llm_client,
                model=request.llm_model,
                messages=messages,
                temperature=0.3,
                max_tokens=1024,
            ):
                if sse_line.startswith("data: "):
                    obj = _json.loads(sse_line[6:].strip())
                    if obj.get("type") == "chunk" and obj.get("content"):
                        full_content += obj["content"]
                        yield f"data: {_json.dumps({'type': 'chunk', 'content': obj['content']})}\n\n"
                    elif obj.get("type") == "done":
                        stream_usage = obj.get("usage", stream_usage)
            steps.append({"step": "done", "detail": "Response generated"})
            yield f"data: {_json.dumps({'type': 'done', 'answer': full_content, 'steps': steps, 'sources': list(sources), 'usage': stream_usage})}\n\n"
        except Exception as e:
            logger.error(f"Orbit agent stream error: {e}")
            yield f"data: {_json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


# ---------- Workflow Execution ----------

class WorkflowStep(BaseModel):
    type: str  # "search" | "agent" | "transform" | "webhook"
    label: Optional[str] = None
    config: dict = {}


class OrbitWorkflowRunRequest(BaseModel):
    steps: List[WorkflowStep]
    trigger_input: Optional[str] = ""
    collection_name: str
    llm_provider: str
    llm_api_key: str
    llm_model: str
    filter_payload: Optional[dict] = None  # ACL: {"source_ids": ["id1","id2"]}
    user_id: Optional[str] = None  # for Salesforce step callback
    node_api_url: Optional[str] = None
    internal_secret: Optional[str] = None
    workflows: Optional[Dict[str, List[dict]]] = None  # workflow_id -> list of step dicts for subflows


def _interpolate(
    text: str,
    trigger_input: str,
    step_outputs: List[dict],
    extra: Optional[dict] = None,
) -> str:
    """Replace {{input}}, {{steps.N.output}}, and {{item}}/{{item_var}} placeholders."""
    if not isinstance(text, str):
        text = str(text)
    text = text.replace("{{input}}", trigger_input or "")
    for i, out in enumerate(step_outputs):
        text = text.replace(f"{{{{steps.{i}.output}}}}", str(out.get("output", "")))
    if extra:
        for k, v in extra.items():
            text = text.replace(f"{{{{{k}}}}}", str(v) if v is not None else "")
    return text


@router.post("/workflow/run")
async def orbit_workflow_run(request: OrbitWorkflowRunRequest):
    """Execute an Orbit workflow step by step and return all step outputs."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE
    import json as _json

    if not request.steps:
        raise HTTPException(status_code=400, detail="Workflow has no steps")

    # Normalize to list of dicts so we can pass same shape for subflows
    steps_list = [
        s.model_dump() if hasattr(s, "model_dump") else (s if isinstance(s, dict) else {"type": getattr(s, "type", ""), "config": getattr(s, "config", None) or {}, "label": getattr(s, "label", "")})
        for s in request.steps
    ]
    usage_acc = [0, 0, None]  # input_tokens, output_tokens, model
    step_outputs = await _run_workflow_steps(
        request, steps_list, request.trigger_input or "", set(), usage_acc
    )
    final_output = step_outputs[-1]["output"] if step_outputs else ""
    usage = {
        "input_tokens": usage_acc[0],
        "output_tokens": usage_acc[1],
        "model": usage_acc[2] or getattr(request, "llm_model", None),
    }
    return {"step_outputs": step_outputs, "final_output": final_output, "usage": usage}


def _step_attr(step: Any, key: str, default: Any = None) -> Any:
    """Get step attribute whether step is dict or object."""
    if isinstance(step, dict):
        return step.get(key, default)
    return getattr(step, key, default)


async def _run_workflow_steps(
    request: OrbitWorkflowRunRequest,
    steps: List[dict],
    trigger_input: str,
    running_workflow_ids: set,
    usage_acc: list,
) -> List[dict]:
    """Run a list of workflow steps and return step_outputs. usage_acc = [input_tokens, output_tokens, model] mutated in place."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE
    import json as _json

    step_outputs: List[dict] = []
    workflows_map = request.workflows or {}

    def _add_usage(u: Optional[dict]) -> None:
        if u:
            usage_acc[0] += u.get("input_tokens", 0)
            usage_acc[1] += u.get("output_tokens", 0)
            if u.get("model"):
                usage_acc[2] = u["model"]

    def _is_truthy(val: str) -> bool:
        if val is None or str(val).strip() == "":
            return False
        s = str(val).strip().lower()
        if s in ("false", "0", "no"):
            return False
        return True

    i = 0
    while i < len(steps):
        step = steps[i]
        step_type = _step_attr(step, "type") or ""
        cfg = _step_attr(step, "config") or {}
        if not isinstance(cfg, dict):
            cfg = {}
        label = (_step_attr(step, "label") or "").strip() or step_type

        run_if = (cfg.get("run_if") or "").strip()
        run_if_branch = (cfg.get("run_if_branch") or "").strip().lower()
        if run_if:
            evaluated = _interpolate(run_if, trigger_input, step_outputs)
            should_run = _is_truthy(evaluated)
            if run_if_branch == "false":
                should_run = not should_run
            if not should_run:
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": run_if, "output": "(skipped — condition false)"})
                i += 1
                continue

        try:
            if step_type == "workflow":
                workflow_id = (cfg.get("workflow_id") or "").strip()
                if not workflow_id:
                    step_outputs.append({"step": i, "type": step_type, "label": label,
                                         "input": "", "output": "(subflow skipped — no workflow_id)"})
                    i += 1
                    continue
                if workflow_id in running_workflow_ids:
                    step_outputs.append({"step": i, "type": step_type, "label": label,
                                         "input": workflow_id, "output": "(subflow skipped — recursion prevented)"})
                    i += 1
                    continue
                child_steps = workflows_map.get(workflow_id)
                if not child_steps:
                    step_outputs.append({"step": i, "type": step_type, "label": label,
                                         "input": workflow_id, "output": "(subflow not found)"})
                    i += 1
                    continue
                sub_input = _interpolate(cfg.get("trigger_input", "{{input}}"), trigger_input, step_outputs)
                child_outputs = await _run_workflow_steps(
                    request, child_steps, sub_input, running_workflow_ids | {workflow_id}, usage_acc
                )
                result = child_outputs[-1]["output"] if child_outputs else ""
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": sub_input[:500] if isinstance(sub_input, str) else str(sub_input)[:500],
                                     "output": result})
                i += 1
                continue

            if step_type == "condition":
                expr = _interpolate(cfg.get("expression", ""), trigger_input, step_outputs)
                op = (cfg.get("operator") or "not_empty").lower()
                val = (cfg.get("value") or "").strip()
                result = "false"
                if op == "not_empty":
                    result = "true" if _is_truthy(expr) else "false"
                elif op == "contains":
                    result = "true" if val and val in str(expr) else "false"
                elif op == "equals":
                    result = "true" if str(expr).strip() == val else "false"
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": expr[:200], "output": result})

            elif step_type == "loop":
                expr = _interpolate(cfg.get("array_expression", "[]"), trigger_input, step_outputs)
                item_var = (cfg.get("item_variable") or "item").strip()
                arr = []
                try:
                    parsed = _json.loads(expr) if isinstance(expr, str) else expr
                    arr = list(parsed) if isinstance(parsed, (list, tuple)) else []
                except Exception:
                    pass
                result = _json.dumps(arr) if arr else "[]"
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": expr[:200] if isinstance(expr, str) else str(expr)[:200],
                                     "output": result, "_loop_items": arr, "_item_var": item_var})
                loop_step_idx = len(step_outputs) - 1

                # Run sub-steps for each item (steps between this loop and next loop)
                body_end = i + 1
                while body_end < len(steps) and _step_attr(steps[body_end], "type") != "loop":
                    body_end += 1
                loop_results = []
                for idx, item in enumerate(arr):
                    item_extra = {item_var: _json.dumps(item) if not isinstance(item, str) else item, "item": _json.dumps(item) if not isinstance(item, str) else item}
                    iter_outputs = list(step_outputs)
                    for j in range(i + 1, body_end):
                        sub = steps[j]
                        sub_cfg = _step_attr(sub, "config") or {}
                        sub_label = _step_attr(sub, "label") or _step_attr(sub, "type")
                        if _step_attr(sub, "type") == "transform":
                            prompt = _interpolate(sub_cfg.get("prompt", "{{item}}"), trigger_input, iter_outputs, item_extra)
                            llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
                            res = await llm_chat_completion_with_usage(
                                client=llm_client,
                                model=request.llm_model,
                                messages=[
                                    {"role": "system", "content": "You are a helpful assistant. Complete the task concisely."},
                                    {"role": "user", "content": prompt},
                                ],
                                temperature=0.3,
                                max_tokens=1500,
                            )
                            iter_outputs.append({"step": j, "type": _step_attr(sub, "type"), "label": sub_label,
                                                 "input": prompt[:200], "output": res["content"], "_loop_iter": idx})
                            _add_usage(res.get("usage"))
                            loop_results.append(res["content"])
                        elif _step_attr(sub, "type") == "search":
                            q = _interpolate(sub_cfg.get("query", "{{item}}"), trigger_input, iter_outputs, item_extra)
                            if not q.strip():
                                q = str(item)
                            limit = int(sub_cfg.get("limit", 5))
                            # Per-step source filter
                            _sub_src = sub_cfg.get("source_ids")
                            if _sub_src and isinstance(_sub_src, str):
                                try:
                                    _sub_src = _json.loads(_sub_src)
                                except Exception:
                                    _sub_src = None
                            _sub_filter = ({"source_ids": _sub_src} if _sub_src else request.filter_payload)
                            txt = "(no results)"
                            try:
                                _qdrant_ensure_collection_http(
                                    request.collection_name,
                                    VECTOR_SIZE,
                                    url=settings.qdrant_url,
                                    api_key=settings.qdrant_api_key or None,
                                )
                                res = orbit_search_points(
                                    collection_name=request.collection_name,
                                    query=q,
                                    limit=limit,
                                    filter_payload=_sub_filter,
                                )
                                txt = "\n\n".join(
                                    f"[{r.get('source_name','')}] {(r.get('content','') or '')[:500]}"
                                    for r in res if r.get("content")
                                ) or "(no results)"
                            except Exception as se:
                                txt = f"(search error: {se})"
                            iter_outputs.append({"step": j, "type": _step_attr(sub, "type"), "label": sub_label,
                                                 "input": q, "output": txt, "_loop_iter": idx})
                            loop_results.append(txt)
                        elif _step_attr(sub, "type") == "agent":
                            msg = _interpolate(sub_cfg.get("message", "{{item}}"), trigger_input, iter_outputs, item_extra)
                            if not msg.strip():
                                msg = str(item)
                            context_text = ""
                            try:
                                _qdrant_ensure_collection_http(
                                    request.collection_name,
                                    VECTOR_SIZE,
                                    url=settings.qdrant_url,
                                    api_key=settings.qdrant_api_key or None,
                                )
                                res = orbit_search_points(
                                    collection_name=request.collection_name,
                                    query=msg,
                                    limit=5,
                                    filter_payload=request.filter_payload,
                                )
                                context_text = "\n\n".join(
                                    f"[{r.get('source_name','')}] {r.get('content','')}"
                                    for r in res if r.get("content")
                                )
                            except Exception:
                                pass
                            system_msg = (sub_cfg.get("instructions") or "You are a helpful assistant.").strip()
                            if context_text:
                                system_msg += f"\n\n## Context\n{context_text}"
                            llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
                            res = await llm_chat_completion_with_usage(
                                client=llm_client,
                                model=request.llm_model,
                                messages=[
                                    {"role": "system", "content": system_msg},
                                    {"role": "user", "content": msg},
                                ],
                                temperature=0.3,
                                max_tokens=2048,
                            )
                            iter_outputs.append({"step": j, "type": _step_attr(sub, "type"), "label": sub_label,
                                                 "input": msg, "output": res["content"], "_loop_iter": idx})
                            _add_usage(res.get("usage"))
                            loop_results.append(res["content"])
                        else:
                            out_str = str(item)
                            iter_outputs.append({"step": j, "type": _step_attr(sub, "type"), "label": sub_label,
                                                 "input": str(item)[:200], "output": out_str, "_loop_iter": idx})
                            loop_results.append(out_str)
                    step_outputs.extend(iter_outputs[len(step_outputs):])
                if loop_results:
                    step_outputs[loop_step_idx]["output"] = _json.dumps(loop_results)
                i = body_end
                continue

            elif step_type == "search":
                query_text = _interpolate(cfg.get("query", "{{input}}"), trigger_input, step_outputs)
                if not query_text.strip():
                    query_text = trigger_input
                limit = int(cfg.get("limit", 5))
                # Per-step source filter: step config source_ids overrides request-level filter_payload
                _step_src = cfg.get("source_ids")
                if _step_src:
                    if isinstance(_step_src, str):
                        try:
                            _step_src = _json.loads(_step_src)
                        except Exception:
                            _step_src = None
                _search_filter = ({"source_ids": _step_src} if _step_src else request.filter_payload)
                results_text = ""
                try:
                    _qdrant_ensure_collection_http(
                        request.collection_name,
                        VECTOR_SIZE,
                        url=settings.qdrant_url,
                        api_key=settings.qdrant_api_key or None,
                    )
                    results = orbit_search_points(
                        collection_name=request.collection_name,
                        query=query_text,
                        limit=limit,
                        filter_payload=_search_filter,
                    )
                    snippets = [
                        f"[{r.get('source_name', '')}] {(r.get('content', '') or '')[:500]}"
                        for r in results if r.get("content")
                    ]
                    results_text = "\n\n".join(snippets) if snippets else "(no results)"
                except Exception as se:
                    results_text = f"(search error: {se})"

                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": query_text, "output": results_text})

            elif step_type == "transform":
                prompt_template = cfg.get("prompt", "Summarize the following:\n\n{{steps.0.output}}")
                prompt = _interpolate(prompt_template, trigger_input, step_outputs)

                llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
                result = await llm_chat_completion_with_usage(
                    client=llm_client,
                    model=request.llm_model,
                    messages=[
                        {"role": "system", "content": "You are a helpful assistant. Complete the task concisely."},
                        {"role": "user", "content": prompt},
                    ],
                    temperature=0.3,
                    max_tokens=1500,
                )
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": prompt, "output": result["content"]})
                _add_usage(result.get("usage"))

            elif step_type == "agent":
                message = _interpolate(cfg.get("message", "{{input}}"), trigger_input, step_outputs)
                if not message.strip():
                    message = trigger_input
                instructions = cfg.get("instructions", "")

                context_text = ""
                try:
                    _qdrant_ensure_collection_http(
                        request.collection_name,
                        VECTOR_SIZE,
                        url=settings.qdrant_url,
                        api_key=settings.qdrant_api_key or None,
                    )
                    results = orbit_search_points(
                        collection_name=request.collection_name,
                        query=message,
                        limit=5,
                        filter_payload=request.filter_payload,
                    )
                    context_text = "\n\n".join(
                        f"[{r.get('source_name', '')}] {r.get('content', '')}"
                        for r in results if r.get("content")
                    )
                except Exception:
                    pass

                system_msg = (instructions or "You are a helpful knowledge assistant.").strip()
                if context_text:
                    system_msg += f"\n\n## Knowledge Base Context\n{context_text}"

                llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
                result = await llm_chat_completion_with_usage(
                    client=llm_client,
                    model=request.llm_model,
                    messages=[
                        {"role": "system", "content": system_msg},
                        {"role": "user", "content": message},
                    ],
                    temperature=0.3,
                    max_tokens=2048,
                )
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": message, "output": result["content"]})
                _add_usage(result.get("usage"))

            elif step_type in ("webhook", "http"):
                import httpx
                url = cfg.get("url", "")
                method = (cfg.get("method", "POST") or "POST").upper()
                if method not in ("GET", "POST", "PUT", "PATCH", "DELETE"):
                    method = "POST"
                payload_template = cfg.get("payload", "{}")
                payload_str = _interpolate(payload_template, trigger_input, step_outputs)
                try:
                    payload_data = _json.loads(payload_str) if payload_str.strip() else {}
                except Exception:
                    payload_data = {"data": payload_str}
                headers = cfg.get("headers") or {}
                if isinstance(headers, str):
                    try:
                        headers = _json.loads(headers) if headers.strip() else {}
                    except Exception:
                        headers = {}

                http_result = "(not sent — no URL configured)"
                if url:
                    try:
                        async with httpx.AsyncClient(timeout=30) as http:
                            req_headers = {"Content-Type": "application/json", **{k: str(v) for k, v in headers.items()}}
                            if method == "GET":
                                resp = await http.get(url, params=payload_data, headers=req_headers)
                            elif method == "POST":
                                resp = await http.post(url, json=payload_data, headers=req_headers)
                            elif method == "PUT":
                                resp = await http.put(url, json=payload_data, headers=req_headers)
                            elif method == "PATCH":
                                resp = await http.patch(url, json=payload_data, headers=req_headers)
                            else:
                                resp = await http.delete(url, headers=req_headers)
                            body_preview = (resp.text or "")[:2000]
                            http_result = f"HTTP {resp.status_code}\n{body_preview}"
                    except Exception as we:
                        http_result = f"Error: {we}"

                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": str(payload_data)[:500], "output": http_result})

            elif step_type == "salesforce":
                import httpx
                org_id = (cfg.get("org_id") or "").strip()
                action = (cfg.get("action") or "query").lower()
                obj = (cfg.get("object") or "").strip()
                soql_raw = _interpolate(cfg.get("soql", ""), trigger_input, step_outputs)
                record_id = _interpolate(cfg.get("record_id", ""), trigger_input, step_outputs).strip()
                data_raw = _interpolate(cfg.get("data", "{}"), trigger_input, step_outputs)
                node_url = (request.node_api_url or "").rstrip("/")
                secret = request.internal_secret or ""
                user_id = request.user_id or ""
                sf_result = "(Salesforce step skipped: configure node_api_url, internal_secret, user_id)"
                if node_url and secret and user_id and org_id and obj:
                    try:
                        payload = {
                            "user_id": user_id,
                            "org_id": org_id,
                            "action": action,
                            "object": obj,
                            "record_id": record_id or None,
                            "soql": soql_raw or None,
                            "data": data_raw if action in ("create", "update") else None,
                        }
                        payload = {k: v for k, v in payload.items() if v is not None}
                        async with httpx.AsyncClient(timeout=30) as http:
                            resp = await http.post(
                                f"{node_url}/api/orbit/internal/execute-salesforce",
                                json=payload,
                                headers={"X-Internal-Secret": secret, "Content-Type": "application/json"},
                            )
                        body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
                        if resp.status_code == 200:
                            sf_result = str(body.get("output", body))[:3000]
                        else:
                            sf_result = f"Error {resp.status_code}: {body.get('error', resp.text)[:500]}"
                    except Exception as se:
                        sf_result = f"Error: {se}"
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": f"{action} {obj}", "output": sf_result})

            else:
                step_outputs.append({"step": i, "type": step_type, "label": label,
                                     "input": "", "output": f"Unknown step type: {step_type}"})

        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Workflow step {i} ({step_type}) failed: {e}")
            step_outputs.append({"step": i, "type": step_type, "label": label,
                                  "input": "", "output": "", "error": str(e)})
            raise HTTPException(status_code=500, detail=f"Step {i} ({label}) failed: {e}")

        i += 1

    return step_outputs


# ---------- Knowledge Base Article Generation ----------

class OrbitArticleGenerateRequest(BaseModel):
    topic: str
    use_knowledge_base: bool = True
    collection_name: str
    llm_provider: str
    llm_api_key: str
    llm_model: str
    filter_payload: Optional[dict] = None  # ACL: {"source_ids": ["id1","id2"]}


@router.post("/article/generate")
async def orbit_article_generate(request: OrbitArticleGenerateRequest):
    """Generate a structured knowledge base article from a topic, optionally grounded in indexed content."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE

    context_text = ""

    # Optionally retrieve relevant context from the user's knowledge base
    if request.use_knowledge_base:
        try:
            _qdrant_ensure_collection_http(
                request.collection_name,
                VECTOR_SIZE,
                url=settings.qdrant_url,
                api_key=settings.qdrant_api_key or None,
            )
            results = orbit_search_points(
                collection_name=request.collection_name,
                query=request.topic,
                limit=8,
                filter_payload=request.filter_payload,
            )
            snippets = [
                f"[{r.get('source_name', '')}] {r.get('content', '')}"
                for r in results if r.get("content")
            ]
            context_text = "\n\n".join(snippets)
            logger.info(f"Article generation: found {len(snippets)} context snippets for topic '{request.topic}'")
        except Exception as e:
            logger.warning(f"Article generation: KB search failed, generating without context: {e}")

    system_prompt = (
        "You are an expert technical writer creating well-structured knowledge base articles. "
        "Write in clear, professional markdown. Structure the article with:\n"
        "- A concise H1 title on the first line (starting with #)\n"
        "- An executive summary paragraph\n"
        "- Relevant H2 sections covering key aspects\n"
        "- Practical examples or steps where appropriate\n"
        "- A brief conclusion\n\n"
        "The article should be comprehensive but concise (400-800 words)."
    )

    if context_text:
        system_prompt += (
            "\n\n## Relevant Knowledge Base Content\n\n"
            "Use the following content from the knowledge base to ground your article:\n\n"
            + context_text
        )

    user_prompt = f"Write a knowledge base article about: {request.topic}"

    try:
        llm_client = get_llm_client(request.llm_provider, request.llm_api_key)
        result = await llm_chat_completion_with_usage(
            client=llm_client,
            model=request.llm_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            max_tokens=2000,
        )
        raw_content = result["content"].strip()

        # Extract title from first H1 line, fallback to topic
        lines = raw_content.splitlines()
        title = request.topic
        content_body = raw_content
        if lines and lines[0].startswith("# "):
            title = lines[0][2:].strip()
            content_body = "\n".join(lines[1:]).strip()

        return {"title": title, "content": content_body}
    except Exception as e:
        logger.error(f"Article generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"Article generation failed: {e}")


# ---------- Ask (RAG Q&A) ----------

class OrbitAskRequest(BaseModel):
    query: str
    collection_name: str
    limit: int = 6
    history: Optional[List[dict]] = []  # [{question: str, answer: str}, ...]
    llm_provider: str
    llm_api_key: str
    llm_model: str
    filter_payload: Optional[dict] = None  # ACL: {"source_ids": ["id1","id2"]}


@router.post("/ask")
async def orbit_ask(request: OrbitAskRequest):
    """RAG Q&A: retrieve relevant chunks from the knowledge base, then synthesize a grounded answer."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage
    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE

    # Step 1: Retrieve relevant chunks
    chunks = []
    try:
        _qdrant_ensure_collection_http(
            request.collection_name,
            VECTOR_SIZE,
            url=settings.qdrant_url,
            api_key=settings.qdrant_api_key or None,
        )
        results = orbit_search_points(
            collection_name=request.collection_name,
            query=request.query,
            limit=request.limit,
            filter_payload=request.filter_payload,
        )
        chunks = [r for r in results if r.get("content")]
    except Exception as e:
        logger.warning(f"Orbit ask: vector search failed: {e}")

    if not chunks:
        return {
            "answer": "I couldn't find any relevant information in your knowledge base to answer that question. Try adding more data sources or rephrasing your question.",
            "sources": [],
            "chunks": [],
            "chunks_used": 0,
            "suggestions": [],
        }

    # Step 2: Build context with source attributions
    seen_sources: list = []
    context_parts = []
    for i, chunk in enumerate(chunks):
        src = chunk["source_name"]
        context_parts.append(f"[{i+1}] Source: {src}\n{chunk['content']}")
        if src not in seen_sources:
            seen_sources.append(src)

    context_text = "\n\n---\n\n".join(context_parts)

    system_prompt = (
        "You are a precise enterprise knowledge assistant. Answer the user's question "
        "using ONLY the provided context excerpts. "
        "Cite sources inline using bracket notation: [1], [2], etc., matching the context numbers. "
        "Include at least one citation per main claim. "
        "If the context doesn't contain enough information, say so and do not invent facts. "
        "Keep the answer concise (2-4 paragraphs max) and well-structured.\n\n"
        f"## Context from Knowledge Base\n\n{context_text}"
    )

    # Step 3: Synthesize answer (include conversation history for follow-up context)
    history_messages = []
    for turn in (request.history or []):
        q = turn.get("question", "")
        a = turn.get("answer", "")
        if q and a:
            history_messages.append({"role": "user", "content": q})
            history_messages.append({"role": "assistant", "content": a})

    import json as _json

    llm_client = get_llm_client(request.llm_provider, request.llm_api_key)

    async def _answer_call():
        return await llm_chat_completion_with_usage(
            client=llm_client,
            model=request.llm_model,
            messages=[
                {"role": "system", "content": system_prompt},
                *history_messages,
                {"role": "user", "content": request.query},
            ],
            temperature=0.2,
            max_tokens=1024,
        )

    async def _suggestions_call(answered_text: str = ""):
        """Generate 3 short follow-up question suggestions after we have the answer."""
        try:
            user_content = (
                f"Question asked: {request.query}\n\n"
                + (f"Answer given: {answered_text[:500]}\n\n" if answered_text else "")
                + "Generate 3 follow-up questions."
            )
            res = await llm_chat_completion_with_usage(
                client=llm_client,
                model=request.llm_model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You generate follow-up questions for a knowledge base Q&A session. "
                            "Return ONLY a JSON array of exactly 3 short question strings (under 12 words each). "
                            "Make them specific, curious, and naturally follow from the question and answer. "
                            "Example: [\"What are the prerequisites?\", \"How does this compare to X?\", \"Can you show an example?\"]"
                        ),
                    },
                    {"role": "user", "content": user_content},
                ],
                temperature=0.7,
                max_tokens=120,
            )
            raw = res["content"].strip()
            # Extract JSON array even if wrapped in markdown code fences
            if "```" in raw:
                raw = raw.split("```")[-2] if raw.count("```") >= 2 else raw.replace("```json", "").replace("```", "")
            suggestions = _json.loads(raw)
            if isinstance(suggestions, list):
                return [str(s) for s in suggestions[:3]]
        except Exception as se:
            logger.debug(f"Orbit ask suggestions call failed (non-fatal): {se}")
        return []

    try:
        answer_result = await _answer_call()
        answer = answer_result["content"]
        suggestions = await _suggestions_call(answer)
    except Exception as e:
        logger.error(f"Orbit ask LLM error: {e}")
        raise HTTPException(status_code=500, detail=f"LLM synthesis failed: {e}")

    main_usage = answer_result.get("usage") or {}
    return {
        "answer": answer,
        "sources": seen_sources,
        "chunks": chunks,
        "chunks_used": len(chunks),
        "suggestions": suggestions,
        "usage": {
            "input_tokens": main_usage.get("input_tokens", 0),
            "output_tokens": main_usage.get("output_tokens", 0),
            "model": main_usage.get("model"),
        },
    }


@router.post("/ask/stream")
async def orbit_ask_stream(request: OrbitAskRequest):
    """Stream RAG answer token-by-token, then send sources/chunks/suggestions in a final event."""
    from app.services.llm_client import get_llm_client, llm_chat_completion_stream, llm_chat_completion_with_usage
    from app.config import settings
    from app.services.vectorstore import orbit_search_points, _qdrant_ensure_collection_http, VECTOR_SIZE
    import json as _json

    chunks = []
    try:
        _qdrant_ensure_collection_http(
            request.collection_name,
            VECTOR_SIZE,
            url=settings.qdrant_url,
            api_key=settings.qdrant_api_key or None,
        )
        results = orbit_search_points(
            collection_name=request.collection_name,
            query=request.query,
            limit=request.limit,
            filter_payload=request.filter_payload,
        )
        chunks = [r for r in results if r.get("content")]
    except Exception as e:
        logger.warning(f"Orbit ask stream: vector search failed: {e}")

    if not chunks:
        _empty_payload = _json.dumps({
            'type': 'done',
            'answer': "I couldn't find any relevant information in your knowledge base to answer that question.",
            'sources': [], 'chunks': [], 'chunks_used': 0, 'suggestions': [],
        })
        async def empty_stream():
            yield f"data: {_empty_payload}\n\n"
        return StreamingResponse(empty_stream(), media_type="text/event-stream")

    seen_sources = []
    context_parts = []
    for i, chunk in enumerate(chunks):
        src = chunk["source_name"]
        context_parts.append(f"[{i+1}] Source: {src}\n{chunk['content']}")
        if src not in seen_sources:
            seen_sources.append(src)
    context_text = "\n\n---\n\n".join(context_parts)
    system_prompt = (
        "You are a precise enterprise knowledge assistant. Answer the user's question using ONLY the provided context. "
        "Cite sources inline as [1], [2]. Include at least one citation per main claim. "
        "If the context doesn't contain enough information, say so.\n\n## Context\n\n" + context_text
    )
    history_messages = []
    for turn in (request.history or []):
        q, a = turn.get("question", ""), turn.get("answer", "")
        if q and a:
            history_messages.append({"role": "user", "content": q})
            history_messages.append({"role": "assistant", "content": a})

    llm_client = get_llm_client(request.llm_provider, request.llm_api_key)

    async def _suggestions_call(answered_text: str):
        try:
            res = await llm_chat_completion_with_usage(
                client=llm_client,
                model=request.llm_model,
                messages=[
                    {"role": "system", "content": "Return ONLY a JSON array of 3 short follow-up question strings. Example: [\"What are the prerequisites?\", \"How does this compare?\"]"},
                    {"role": "user", "content": f"Question: {request.query}\nAnswer: {answered_text[:400]}\nGenerate 3 follow-up questions."},
                ],
                temperature=0.7,
                max_tokens=120,
            )
            raw = res["content"].strip().replace("```json", "").replace("```", "").strip()
            suggestions = _json.loads(raw)
            return [str(s) for s in suggestions[:3]] if isinstance(suggestions, list) else []
        except Exception:
            return []

    async def event_stream():
        full_content = ""
        stream_usage = {"input_tokens": 0, "output_tokens": 0, "model": request.llm_model}
        try:
            async for sse_line in llm_chat_completion_stream(
                client=llm_client,
                model=request.llm_model,
                messages=[{"role": "system", "content": system_prompt}, *history_messages, {"role": "user", "content": request.query}],
                temperature=0.2,
                max_tokens=1024,
            ):
                if sse_line.startswith("data: "):
                    payload = sse_line[6:].strip()
                    if not payload:
                        continue
                    try:
                        obj = _json.loads(payload)
                        if obj.get("type") == "chunk" and obj.get("content"):
                            full_content += obj["content"]
                            yield sse_line
                        elif obj.get("type") == "done":
                            if obj.get("usage"):
                                stream_usage["input_tokens"] = obj["usage"].get("input_tokens", 0)
                                stream_usage["output_tokens"] = obj["usage"].get("output_tokens", 0)
                                stream_usage["model"] = obj["usage"].get("model") or request.llm_model
                            break
                        elif obj.get("type") == "error":
                            yield sse_line
                            return
                    except _json.JSONDecodeError:
                        yield sse_line
            suggestions = await _suggestions_call(full_content)
            yield f"data: {_json.dumps({'type': 'done', 'answer': full_content, 'sources': seen_sources, 'chunks': chunks, 'chunks_used': len(chunks), 'suggestions': suggestions, 'usage': stream_usage})}\n\n"
        except Exception as e:
            logger.error(f"Orbit ask stream error: {e}")
            yield f"data: {_json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
