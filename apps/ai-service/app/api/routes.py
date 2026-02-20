from typing import Optional
from fastapi import APIRouter, HTTPException, Body
from fastapi.responses import StreamingResponse
import logging

from app.models.request import (
    ChatRequest,
    EmbedRequest,
    IndexRequest,
    MigrateRequest,
    WisdomIndexRequest,
    WisdomSearchRequest,
    DeleteVectorsBody,
    VectorTestRequest,
)
from app.models.response import ChatResponse, IndexResponse, MigrateResponse, WisdomSearchResponse, WisdomSearchResult
from app.config import settings
from app.services.rag import rag_service
from app.services.vectorstore import vector_store, get_store_for_request
from app.services.code_converter import code_converter
from app.adapters import list_adapters

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Chat with the migration assistant"""
    try:
        result = await rag_service.chat(
            org_id=request.org_id,
            message=request.message,
            history=request.history,
            target_crm=request.target_crm,
            llm_provider=request.llm_provider,
            llm_api_key=request.llm_api_key,
            llm_model=request.llm_model,
            org_name=request.org_name,
            vector_config=request.vector_config,
        )
        return ChatResponse(**result)
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chat/stream")
async def chat_stream(request: ChatRequest):
    """Streaming chat with the migration assistant"""
    try:
        return StreamingResponse(
            rag_service.chat_stream(
                org_id=request.org_id,
                message=request.message,
                history=request.history,
                target_crm=request.target_crm,
                llm_provider=request.llm_provider,
                llm_api_key=request.llm_api_key,
                llm_model=request.llm_model,
                org_name=request.org_name,
                vector_config=request.vector_config,
            ),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )
    except Exception as e:
        logger.error(f"Chat stream error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/embed")
async def embed_texts(request: EmbedRequest):
    """Return embedding vectors for the given texts (OpenAI only, no Qdrant). Uses embedding_model/vector_size from request when set (Connect Vector)."""
    from app.services.vectorstore import _openai_embed_batch
    if not request.texts:
        return {"vectors": []}
    vectors = _openai_embed_batch(
        request.texts,
        model=request.embedding_model,
        vector_size=request.vector_size,
    )
    return {"vectors": vectors}


@router.post("/index", response_model=IndexResponse)
async def index_metadata(request: IndexRequest):
    """Index Salesforce metadata into vector store"""
    try:
        store = get_store_for_request(request.vector_config)
        count = store.index_metadata(request.org_id, request.metadata, org_name=request.org_name)
        collections_after = store.list_collection_names()
        backend = (getattr(settings, "vector_store_backend", "qdrant") or "qdrant").strip().lower()
        qdrant_url = settings.qdrant_url if backend == "qdrant" else ""
        if request.vector_config:
            backend = request.vector_config.provider
            qdrant_url = getattr(request.vector_config, "url", None) or ""
        return IndexResponse(
            success=True,
            chunks_indexed=count,
            message=f"Indexed {count} items for org {request.org_id}",
            collections_after=collections_after,
            qdrant_url=qdrant_url or None,
        )
    except Exception as e:
        logger.error(f"Index error: {e}")
        return IndexResponse(success=False, message=str(e))


@router.post("/migrate", response_model=MigrateResponse)
async def migrate_code(request: MigrateRequest):
    """Convert Apex code to target CRM code"""
    try:
        result = await code_converter.convert(
            code=request.code,
            component_type=request.component_type,
            target_crm=request.target_crm,
            llm_provider=request.llm_provider,
            llm_api_key=request.llm_api_key,
            llm_model=request.llm_model,
        )
        return MigrateResponse(**result)
    except Exception as e:
        logger.error(f"Migrate error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/migrate/stream")
async def migrate_stream(request: MigrateRequest):
    """Streaming code conversion"""
    try:
        return StreamingResponse(
            code_converter.convert_stream(
                code=request.code,
                component_type=request.component_type,
                target_crm=request.target_crm,
                llm_provider=request.llm_provider,
                llm_api_key=request.llm_api_key,
                llm_model=request.llm_model,
            ),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )
    except Exception as e:
        logger.error(f"Migrate stream error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/qdrant-collections")
async def get_qdrant_collections():
    """List collection names (default store from env). For API verification."""
    backend = (getattr(settings, "vector_store_backend", "qdrant") or "qdrant").strip().lower()
    qdrant_url = settings.qdrant_url if backend == "qdrant" else ""
    try:
        names = vector_store.list_collection_names()
        return {"collections": names, "qdrant_url": qdrant_url}
    except Exception as e:
        logger.warning(f"qdrant-collections: {e}")
        return {"collections": [], "qdrant_url": qdrant_url, "error": str(e)}


@router.post("/vector/collections")
async def post_vector_collections(request: VectorTestRequest):
    """List collection/namespace names using optional vector_config. For testing Connect Vector credentials."""
    try:
        store = get_store_for_request(request.vector_config)
        names = store.list_collection_names()
        backend = getattr(request.vector_config, "provider", None) if request.vector_config else None
        if not backend:
            backend = (getattr(settings, "vector_store_backend", "qdrant") or "qdrant").strip().lower()
        return {"collections": names, "backend": backend or "unknown", "error": None}
    except Exception as e:
        logger.warning(f"vector/collections: {e}")
        return {"collections": [], "backend": None, "error": str(e)}


@router.delete("/delete/{org_id}")
async def delete_org_vectors(org_id: str, body: Optional[DeleteVectorsBody] = Body(None)):
    """Delete all vectors for an org (metadata + wisdom collections). Always returns 200 so indexing can continue; delete failures are non-fatal."""
    org_name = getattr(body, "org_name", None) if body else None
    vector_config = getattr(body, "vector_config", None) if body else None
    try:
        store = get_store_for_request(vector_config)
        store.delete_collection(org_id, org_name=org_name)
        return {"message": f"Deleted vectors for org {org_id}"}
    except Exception as e:
        logger.warning(f"Delete vectors (non-fatal): {e}")
        return {"message": f"No collections to delete for org {org_id}"}


@router.post("/wisdom/index")
async def wisdom_index(request: WisdomIndexRequest):
    """Index synced object schema for Wisdom AI (natural language → object/chart). Call after data sync."""
    try:
        store = get_store_for_request(request.vector_config)
        count = store.index_wisdom(request.org_id, request.objects, org_name=request.org_name)
        return {"success": True, "indexed": count, "message": f"Indexed {count} objects for Wisdom AI"}
    except Exception as e:
        # Log full details including Pinecone response body if available
        body = getattr(e, "body", None) or getattr(e, "response_body", None) or ""
        logger.error(f"Wisdom index error: {e} | response_body={body}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/wisdom/search", response_model=WisdomSearchResponse)
async def wisdom_search(request: WisdomSearchRequest):
    """Semantic search over Wisdom schema. Returns best-matching object(s) for the natural language query. Returns empty on vector DB failure (graceful degradation)."""
    try:
        store = get_store_for_request(request.vector_config)
        hits = store.search_wisdom(request.org_id, request.message, k=request.top_k, org_name=request.org_name)
        results = [
            WisdomSearchResult(
                objectApiName=h.get("objectApiName"),
                label=h.get("label"),
                groupByHint=h.get("groupByHint"),
                fieldNames=h.get("fieldNames") or [],
                score=h.get("score") or 0,
            )
            for h in hits
        ]
        top = results[0] if results else None
        return WisdomSearchResponse(
            results=results,
            objectApiName=top.objectApiName if top else None,
            groupByHint=top.groupByHint if top else None,
        )
    except Exception as e:
        logger.warning(f"Wisdom search error (returning empty): {e}")
        return WisdomSearchResponse(results=[], objectApiName=None, groupByHint=None)


@router.get("/adapters")
async def get_adapters():
    """List available CRM adapters"""
    return {"adapters": list_adapters()}
