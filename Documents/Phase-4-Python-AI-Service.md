# Phase 4: Python AI Service

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 4 - Python AI Service |
| Version | 1.0 |
| Prerequisites | Phase 1, Phase 3 |
| Estimated Time | 4-5 days |

---

## 1. Overview

This phase implements:
- FastAPI service for AI operations
- LangChain RAG pipeline
- ChromaDB for vector storage (per-tenant)
- Apex to C# code conversion
- Migration plan generation
- OpenAI integration

---

## 2. Project Structure

```
apps/ai-service/
├── app/
│   ├── __init__.py
│   ├── main.py                 # FastAPI entry point
│   ├── config.py               # Configuration
│   ├── api/
│   │   ├── __init__.py
│   │   ├── routes.py           # API routes
│   │   ├── chat.py             # Chat endpoints
│   │   ├── index.py            # Indexing endpoints
│   │   └── migrate.py          # Code migration endpoints
│   ├── services/
│   │   ├── __init__.py
│   │   ├── rag.py              # RAG service
│   │   ├── vectorstore.py      # ChromaDB management
│   │   ├── code_converter.py   # Apex to C# conversion
│   │   ├── migration.py        # Migration planning
│   │   └── llm.py              # LLM client
│   ├── models/
│   │   ├── __init__.py
│   │   ├── request.py          # Request models
│   │   └── response.py         # Response models
│   └── utils/
│       ├── __init__.py
│       └── logger.py           # Logging
├── requirements.txt
├── Dockerfile
└── docker-compose.yml
```

---

## 3. Dependencies

Create `apps/ai-service/requirements.txt`:

```
# FastAPI
fastapi==0.109.0
uvicorn[standard]==0.27.0
python-multipart==0.0.6

# LangChain
langchain==0.1.0
langchain-openai==0.0.2
langchain-community==0.0.10

# Vector Store
chromadb==0.4.22

# OpenAI
openai==1.10.0

# Data Processing
pydantic==2.5.3
pydantic-settings==2.1.0

# Database
psycopg2-binary==2.9.9
asyncpg==0.29.0

# Redis
redis==5.0.1

# Utilities
python-dotenv==1.0.0
httpx==0.26.0
tenacity==8.2.3
```

---

## 4. Configuration

Create `apps/ai-service/app/config.py`:

```python
from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    # API
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    debug: bool = False
    
    # Database
    database_url: str = "postgresql://user:pass@localhost:5432/sf2d365"
    
    # Redis
    redis_url: str = "redis://localhost:6379"
    
    # OpenAI
    openai_api_key: str = ""
    openai_chat_model: str = "gpt-4o"
    openai_embedding_model: str = "text-embedding-3-small"
    
    # ChromaDB
    chroma_persist_directory: str = "./chroma_data"
    
    # RAG
    chunk_size: int = 1000
    chunk_overlap: int = 200
    retrieval_k: int = 10
    
    class Config:
        env_file = ".env"

@lru_cache()
def get_settings() -> Settings:
    return Settings()

settings = get_settings()
```

---

## 5. FastAPI Application

Create `apps/ai-service/app/main.py`:

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

from app.config import settings
from app.api.routes import router
from app.services.vectorstore import VectorStoreManager

# Configure logging
logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Lifespan for startup/shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("🚀 Starting AI Service...")
    VectorStoreManager.initialize()
    yield
    # Shutdown
    logger.info("👋 Shutting down AI Service...")

# Create app
app = FastAPI(
    title="SF2D365 AI Service",
    description="AI-powered Salesforce to Dynamics 365 migration assistant",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routes
app.include_router(router, prefix="/api")

# Health check
@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "ai-service"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=settings.debug,
    )
```

---

## 6. Request/Response Models

Create `apps/ai-service/app/models/request.py`:

```python
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class ChatRequest(BaseModel):
    org_id: str = Field(..., description="Salesforce org ID")
    session_id: str = Field(..., description="Chat session ID")
    message: str = Field(..., description="User message")
    user_id: str = Field(..., description="User ID")

class IndexRequest(BaseModel):
    org_id: str = Field(..., description="Salesforce org ID")
    metadata: Dict[str, Any] = Field(..., description="Salesforce metadata")

class CodeMigrationRequest(BaseModel):
    org_id: str = Field(..., description="Salesforce org ID")
    component_name: str = Field(..., description="Apex class or trigger name")
    component_type: str = Field(default="class", description="class or trigger")

class MigrationPlanRequest(BaseModel):
    org_id: str = Field(..., description="Salesforce org ID")
```

Create `apps/ai-service/app/models/response.py`:

```python
from pydantic import BaseModel
from typing import List, Optional, Dict, Any

class ChatResponse(BaseModel):
    response: str
    sources: List[str] = []
    session_id: str

class IndexResponse(BaseModel):
    success: bool
    chunks_indexed: int
    message: str

class CodeMigrationResponse(BaseModel):
    original_code: str
    converted_code: str
    component_name: str
    migration_notes: List[str] = []

class MigrationPlanResponse(BaseModel):
    plan: Dict[str, Any]
    summary: str
    estimated_effort: str
```

---

## 7. Vector Store Manager

Create `apps/ai-service/app/services/vectorstore.py`:

```python
import chromadb
from chromadb.config import Settings as ChromaSettings
from langchain_openai import OpenAIEmbeddings
from langchain_community.vectorstores import Chroma
from typing import Dict, List, Any, Optional
import logging
import os

from app.config import settings

logger = logging.getLogger(__name__)

class VectorStoreManager:
    _client: chromadb.PersistentClient = None
    _embeddings: OpenAIEmbeddings = None
    _collections: Dict[str, Chroma] = {}
    
    @classmethod
    def initialize(cls):
        """Initialize ChromaDB client and embeddings"""
        logger.info("Initializing VectorStoreManager...")
        
        # Create persist directory
        os.makedirs(settings.chroma_persist_directory, exist_ok=True)
        
        # Initialize ChromaDB client
        cls._client = chromadb.PersistentClient(
            path=settings.chroma_persist_directory,
            settings=ChromaSettings(
                anonymized_telemetry=False,
                allow_reset=True,
            )
        )
        
        # Initialize embeddings
        if settings.openai_api_key:
            cls._embeddings = OpenAIEmbeddings(
                model=settings.openai_embedding_model,
                openai_api_key=settings.openai_api_key,
            )
        
        logger.info("✅ VectorStoreManager initialized")
    
    @classmethod
    def get_collection(cls, org_id: str) -> Chroma:
        """Get or create a collection for an org"""
        collection_name = f"org_{org_id.replace('-', '_')}"
        
        if collection_name not in cls._collections:
            cls._collections[collection_name] = Chroma(
                client=cls._client,
                collection_name=collection_name,
                embedding_function=cls._embeddings,
            )
            logger.info(f"Created collection: {collection_name}")
        
        return cls._collections[collection_name]
    
    @classmethod
    def delete_collection(cls, org_id: str):
        """Delete a collection for an org"""
        collection_name = f"org_{org_id.replace('-', '_')}"
        
        try:
            cls._client.delete_collection(collection_name)
            if collection_name in cls._collections:
                del cls._collections[collection_name]
            logger.info(f"Deleted collection: {collection_name}")
        except Exception as e:
            logger.error(f"Failed to delete collection: {e}")
    
    @classmethod
    def index_metadata(cls, org_id: str, metadata: Dict[str, Any]) -> int:
        """Index Salesforce metadata into vector store"""
        collection = cls.get_collection(org_id)
        
        # Clear existing data
        try:
            existing = collection.get()
            if existing and existing['ids']:
                collection.delete(ids=existing['ids'])
        except:
            pass
        
        # Generate chunks
        chunks = cls._generate_chunks(metadata)
        
        if not chunks:
            return 0
        
        # Add to collection
        texts = [c['text'] for c in chunks]
        metadatas = [c['metadata'] for c in chunks]
        ids = [c['id'] for c in chunks]
        
        collection.add_texts(
            texts=texts,
            metadatas=metadatas,
            ids=ids,
        )
        
        logger.info(f"Indexed {len(chunks)} chunks for org {org_id}")
        return len(chunks)
    
    @classmethod
    def search(cls, org_id: str, query: str, k: int = 10) -> List[Dict]:
        """Search for relevant chunks"""
        collection = cls.get_collection(org_id)
        
        results = collection.similarity_search_with_score(query, k=k)
        
        return [
            {
                'content': doc.page_content,
                'metadata': doc.metadata,
                'score': score,
            }
            for doc, score in results
        ]
    
    @classmethod
    def _generate_chunks(cls, metadata: Dict[str, Any]) -> List[Dict]:
        """Generate text chunks from metadata"""
        chunks = []
        
        # Summary chunk
        objects = metadata.get('objects', [])
        custom_objects = [o for o in objects if o.get('custom')]
        
        summary = f"""Salesforce Org Summary:
- Total Objects: {len(objects)} ({len(custom_objects)} custom)
- Custom Fields: {len(metadata.get('customFields', []))}
- Flows: {len(metadata.get('flows', []))}
- Apex Classes: {len(metadata.get('apexClasses', []))}
- Apex Triggers: {len(metadata.get('apexTriggers', []))}
- Validation Rules: {len(metadata.get('validationRules', []))}
"""
        chunks.append({
            'id': 'summary',
            'text': summary,
            'metadata': {'type': 'summary', 'name': 'Org Summary'}
        })
        
        # Object chunks
        for obj in objects:
            d365_entity = cls._get_d365_mapping(obj.get('name', ''))
            custom_fields = [f for f in obj.get('fields', []) if f.get('custom')]
            
            text = f"""Object: {obj.get('label')} ({obj.get('name')})
Type: {'Custom' if obj.get('custom') else 'Standard'}
D365 Entity: {d365_entity}
Total Fields: {obj.get('fieldCount', 0)}
Custom Fields: {len(custom_fields)}

Key Fields:
{chr(10).join([f"- {f.get('label')} ({f.get('name')}): {f.get('type')}" for f in obj.get('fields', [])[:20]])}
"""
            chunks.append({
                'id': f"object_{obj.get('name')}",
                'text': text,
                'metadata': {
                    'type': 'object',
                    'name': obj.get('name'),
                    'label': obj.get('label'),
                    'custom': obj.get('custom'),
                }
            })
        
        # Apex class chunks
        for cls_item in metadata.get('apexClasses', []):
            approach = cls._get_apex_approach(cls_item.get('name', ''))
            text = f"""Apex Class: {cls_item.get('name')}
API Version: {cls_item.get('apiVersion')}
Status: {cls_item.get('status')}
D365 Approach: {approach}

Code:
{cls_item.get('body', 'Source not available')[:2000]}
"""
            chunks.append({
                'id': f"apex_class_{cls_item.get('name')}",
                'text': text,
                'metadata': {
                    'type': 'apex_class',
                    'name': cls_item.get('name'),
                    'has_body': bool(cls_item.get('body')),
                }
            })
        
        # Trigger chunks
        for trigger in metadata.get('apexTriggers', []):
            text = f"""Apex Trigger: {trigger.get('name')}
API Version: {trigger.get('apiVersion')}
Status: {trigger.get('status')}
D365 Approach: C# Plugin (IPlugin)

Code:
{trigger.get('body', 'Source not available')}
"""
            chunks.append({
                'id': f"apex_trigger_{trigger.get('name')}",
                'text': text,
                'metadata': {
                    'type': 'apex_trigger',
                    'name': trigger.get('name'),
                    'has_body': bool(trigger.get('body')),
                }
            })
        
        # Flow chunks
        for flow in metadata.get('flows', []):
            d365_approach = 'Power Automate' if flow.get('processType') != 'Flow' else 'Power Apps'
            text = f"""Flow: {flow.get('label')} ({flow.get('name')})
Type: {flow.get('processType')}
Status: {flow.get('status')}
Trigger: {flow.get('triggerType', 'N/A')}
D365 Approach: {d365_approach}
"""
            chunks.append({
                'id': f"flow_{flow.get('name')}",
                'text': text,
                'metadata': {
                    'type': 'flow',
                    'name': flow.get('name'),
                    'status': flow.get('status'),
                }
            })
        
        return chunks
    
    @staticmethod
    def _get_d365_mapping(sf_object: str) -> str:
        mappings = {
            'Account': 'account',
            'Contact': 'contact',
            'Lead': 'lead',
            'Opportunity': 'opportunity',
            'Case': 'incident',
            'Task': 'task',
            'Event': 'appointment',
            'Campaign': 'campaign',
        }
        return mappings.get(sf_object, f"new_{sf_object.replace('__c', '').lower()}")
    
    @staticmethod
    def _get_apex_approach(name: str) -> str:
        name_lower = name.lower()
        if 'test' in name_lower:
            return 'Unit Tests (NUnit/xUnit)'
        if 'controller' in name_lower:
            return 'Custom API / Plugin'
        if 'trigger' in name_lower or 'handler' in name_lower:
            return 'C# Plugin (IPlugin)'
        if 'batch' in name_lower:
            return 'Azure Function'
        if 'schedule' in name_lower:
            return 'Scheduled Flow'
        return 'C# Plugin / Custom API'
```

---

## 8. RAG Service

Create `apps/ai-service/app/services/rag.py`:

```python
from langchain_openai import ChatOpenAI
from langchain.prompts import ChatPromptTemplate
from langchain.schema import HumanMessage, SystemMessage
from typing import List, Dict, Any
import logging

from app.config import settings
from app.services.vectorstore import VectorStoreManager

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert Salesforce to Dynamics 365 migration assistant.

## Your Knowledge
- Salesforce: Objects, Fields, Apex, Flows, Triggers, Validation Rules
- Dynamics 365: Entities, Columns, C# Plugins, Power Automate, Business Rules

## Object Mappings
Account → account, Contact → contact, Lead → lead, Opportunity → opportunity,
Case → incident, Task → task, Campaign → campaign

## Code Conversion (Apex → C#)
- Trigger → Plugin (IPlugin interface)
- SOQL → QueryExpression or FetchXML
- Trigger.new → context.InputParameters["Target"]
- insert/update/delete → service.Create/Update/Delete

## Instructions
1. Use the CONTEXT to answer questions accurately
2. Include D365 migration recommendations
3. Use markdown tables for comparisons
4. Provide code examples when relevant
"""

class RAGService:
    def __init__(self):
        self.llm = None
        if settings.openai_api_key:
            self.llm = ChatOpenAI(
                model=settings.openai_chat_model,
                temperature=0.7,
                openai_api_key=settings.openai_api_key,
            )
    
    async def chat(
        self,
        org_id: str,
        message: str,
        history: List[Dict] = None
    ) -> Dict[str, Any]:
        """Process a chat message using RAG"""
        
        # Retrieve relevant context
        search_results = VectorStoreManager.search(org_id, message, k=settings.retrieval_k)
        
        context = "\n\n".join([
            f"### {r['metadata'].get('type', 'info').upper()}: {r['metadata'].get('name', 'Unknown')}\n{r['content']}"
            for r in search_results[:5]
        ])
        
        sources = [r['metadata'].get('name', 'Unknown') for r in search_results[:5]]
        
        # Build prompt
        if not self.llm:
            # Fallback without LLM
            return {
                'response': self._fallback_response(message, context),
                'sources': sources,
            }
        
        # Create messages
        messages = [
            SystemMessage(content=SYSTEM_PROMPT),
            SystemMessage(content=f"## CONTEXT\n{context}"),
        ]
        
        # Add history
        if history:
            for h in history[-6:]:
                if h['role'] == 'user':
                    messages.append(HumanMessage(content=h['content']))
                else:
                    messages.append(SystemMessage(content=h['content']))
        
        messages.append(HumanMessage(content=message))
        
        try:
            response = await self.llm.ainvoke(messages)
            return {
                'response': response.content,
                'sources': sources,
            }
        except Exception as e:
            logger.error(f"LLM error: {e}")
            return {
                'response': self._fallback_response(message, context),
                'sources': sources,
            }
    
    def _fallback_response(self, query: str, context: str) -> str:
        """Generate response without LLM"""
        q = query.lower()
        
        if 'how many' in q or 'count' in q:
            return f"## Metadata Summary\n\n{context}"
        
        if 'migrate' in q or 'convert' in q:
            return f"## Migration Information\n\n{context}\n\n---\n*For detailed migration, configure OpenAI API key.*"
        
        return f"## Analysis Results\n\n{context}"


# Singleton instance
rag_service = RAGService()
```

---

## 9. Code Converter

Create `apps/ai-service/app/services/code_converter.py`:

```python
from langchain_openai import ChatOpenAI
from typing import Dict, Any, Optional
import logging

from app.config import settings

logger = logging.getLogger(__name__)

CONVERSION_PROMPT = """Convert this Salesforce Apex code to a Dynamics 365 C# Plugin.

## Conversion Rules:
1. Apex Trigger → C# Plugin implementing IPlugin
2. SOQL → QueryExpression
3. Trigger.new → context.InputParameters["Target"]
4. Trigger.old → context.PreEntityImages["PreImage"]
5. insert/update/delete → service.Create/Update/Delete
6. System.debug() → tracingService.Trace()

## Apex Code:
```apex
{code}
```

Create a complete, production-ready C# plugin with:
1. All necessary using statements
2. IPlugin implementation
3. Proper error handling
4. Comments explaining the conversion
"""

class CodeConverter:
    def __init__(self):
        self.llm = None
        if settings.openai_api_key:
            self.llm = ChatOpenAI(
                model=settings.openai_chat_model,
                temperature=0.3,  # Lower for code
                openai_api_key=settings.openai_api_key,
            )
    
    async def convert(
        self,
        code: str,
        component_name: str,
        component_type: str = "class"
    ) -> Dict[str, Any]:
        """Convert Apex code to C#"""
        
        if not code:
            return {
                'converted_code': self._get_template(component_name, component_type),
                'notes': ['Source code not available, providing template'],
            }
        
        if not self.llm:
            return {
                'converted_code': self._get_template(component_name, component_type),
                'notes': ['LLM not configured, providing template'],
            }
        
        try:
            prompt = CONVERSION_PROMPT.format(code=code)
            response = await self.llm.ainvoke(prompt)
            
            return {
                'converted_code': response.content,
                'notes': ['Converted using AI'],
            }
        except Exception as e:
            logger.error(f"Conversion error: {e}")
            return {
                'converted_code': self._get_template(component_name, component_type),
                'notes': [f'Conversion failed: {str(e)}'],
            }
    
    def _get_template(self, name: str, type: str) -> str:
        plugin_name = name.replace('Trigger', 'Plugin').replace('Controller', 'Plugin')
        
        return f'''```csharp
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using System;

namespace Plugins
{{
    /// <summary>
    /// Converted from Salesforce {type}: {name}
    /// </summary>
    public class {plugin_name} : IPlugin
    {{
        public void Execute(IServiceProvider serviceProvider)
        {{
            var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
            var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
            var service = factory.CreateOrganizationService(context.UserId);
            var trace = (ITracingService)serviceProvider.GetService(typeof(ITracingService));

            try
            {{
                trace.Trace("{plugin_name} started");

                if (context.InputParameters.Contains("Target") && 
                    context.InputParameters["Target"] is Entity target)
                {{
                    // TODO: Add your converted logic here
                    trace.Trace($"Processing: {{target.LogicalName}}");
                }}

                trace.Trace("{plugin_name} completed");
            }}
            catch (Exception ex)
            {{
                trace.Trace($"Error: {{ex.Message}}");
                throw new InvalidPluginExecutionException(ex.Message, ex);
            }}
        }}
    }}
}}
```'''


# Singleton
code_converter = CodeConverter()
```

---

## 10. API Routes

Create `apps/ai-service/app/api/routes.py`:

```python
from fastapi import APIRouter, HTTPException
from app.models.request import ChatRequest, IndexRequest, CodeMigrationRequest
from app.models.response import ChatResponse, IndexResponse, CodeMigrationResponse
from app.services.rag import rag_service
from app.services.vectorstore import VectorStoreManager
from app.services.code_converter import code_converter
import logging

logger = logging.getLogger(__name__)
router = APIRouter()

@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Process a chat message"""
    try:
        result = await rag_service.chat(
            org_id=request.org_id,
            message=request.message,
        )
        
        return ChatResponse(
            response=result['response'],
            sources=result['sources'],
            session_id=request.session_id,
        )
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/index", response_model=IndexResponse)
async def index_metadata(request: IndexRequest):
    """Index Salesforce metadata"""
    try:
        chunks = VectorStoreManager.index_metadata(
            org_id=request.org_id,
            metadata=request.metadata,
        )
        
        return IndexResponse(
            success=True,
            chunks_indexed=chunks,
            message=f"Indexed {chunks} chunks",
        )
    except Exception as e:
        logger.error(f"Index error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/migrate", response_model=CodeMigrationResponse)
async def migrate_code(request: CodeMigrationRequest):
    """Convert Apex code to C#"""
    try:
        # Get code from vector store
        results = VectorStoreManager.search(
            org_id=request.org_id,
            query=request.component_name,
            k=1,
        )
        
        if not results:
            raise HTTPException(status_code=404, detail="Component not found")
        
        component = results[0]
        code = component['content']
        
        # Convert
        result = await code_converter.convert(
            code=code,
            component_name=request.component_name,
            component_type=request.component_type,
        )
        
        return CodeMigrationResponse(
            original_code=code,
            converted_code=result['converted_code'],
            component_name=request.component_name,
            migration_notes=result['notes'],
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Migration error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/index/{org_id}")
async def delete_index(org_id: str):
    """Delete an org's vector index"""
    try:
        VectorStoreManager.delete_collection(org_id)
        return {"message": "Index deleted"}
    except Exception as e:
        logger.error(f"Delete error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
```

---

## 11. Dockerfile

Create `apps/ai-service/Dockerfile`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first for caching
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application
COPY . .

# Create data directory
RUN mkdir -p /app/chroma_data

# Expose port
EXPOSE 8000

# Run
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 12. Checklist

- [ ] FastAPI application setup
- [ ] ChromaDB vector store per tenant
- [ ] LangChain RAG pipeline
- [ ] Code conversion service
- [ ] API endpoints implemented
- [ ] Docker configuration
- [ ] Error handling
- [ ] Logging configured

---

## 13. Next Phase

After completing Phase 4:
1. Test AI service endpoints
2. Verify RAG retrieval quality
3. Test code conversion
4. Proceed to **Phase 5: Salesforce Integration**

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-3-Backend-API.md](./Phase-3-Backend-API.md) |
| Next | [Phase-5-Salesforce-Integration.md](./Phase-5-Salesforce-Integration.md) |
