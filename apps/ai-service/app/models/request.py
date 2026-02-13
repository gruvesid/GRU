from pydantic import BaseModel
from typing import List, Dict, Any, Optional


class ChatRequest(BaseModel):
    org_id: str
    message: str
    history: List[Dict[str, str]] = []
    target_crm: str = "dynamics365"
    llm_provider: Optional[str] = None
    llm_api_key: Optional[str] = None
    llm_model: Optional[str] = None


class IndexRequest(BaseModel):
    org_id: str
    metadata: Dict[str, Any]


class MigrateRequest(BaseModel):
    code: str
    component_type: str
    org_id: str
    target_crm: str = "dynamics365"
    llm_provider: Optional[str] = None
    llm_api_key: Optional[str] = None
    llm_model: Optional[str] = None


class DocumentUploadRequest(BaseModel):
    category: str
    tags: Optional[List[str]] = None
