from fastapi import APIRouter, HTTPException
import logging

from app.models.request import ChatRequest, IndexRequest, MigrateRequest
from app.models.response import ChatResponse, IndexResponse, MigrateResponse
from app.services.rag import rag_service
from app.services.vectorstore import vector_store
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
        )
        return ChatResponse(**result)
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/index", response_model=IndexResponse)
async def index_metadata(request: IndexRequest):
    """Index Salesforce metadata into vector store"""
    try:
        count = vector_store.index_metadata(request.org_id, request.metadata)
        return IndexResponse(
            success=True,
            chunks_indexed=count,
            message=f"Indexed {count} items for org {request.org_id}",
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


@router.delete("/delete/{org_id}")
async def delete_org_vectors(org_id: str):
    """Delete all vectors for an org"""
    try:
        vector_store.delete_collection(org_id)
        return {"message": f"Deleted vectors for org {org_id}"}
    except Exception as e:
        logger.error(f"Delete error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/adapters")
async def get_adapters():
    """List available CRM adapters"""
    return {"adapters": list_adapters()}
