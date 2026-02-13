from pydantic import BaseModel
from typing import List, Dict, Any, Optional


class ChatResponse(BaseModel):
    response: str
    sources: List[Dict[str, Any]] = []
    target_crm: Optional[str] = None


class IndexResponse(BaseModel):
    success: bool
    chunks_indexed: int = 0
    message: str = ""


class TokenUsage(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0
    model: str = ""


class MigrateResponse(BaseModel):
    converted_code: str
    target_language: str
    target_crm: str
    notes: List[str] = []
    usage: Optional[TokenUsage] = None


class DocumentUploadResponse(BaseModel):
    document_id: str
    filename: str
    chunk_count: int
    status: str
