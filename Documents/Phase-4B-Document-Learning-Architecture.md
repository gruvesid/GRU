# Phase 4B: Document Learning Architecture

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 4B - Document Learning (PDF Upload) |
| Version | 1.0 |
| Purpose | Enable system to learn from uploaded D365 documentation |
| Enhancement Type | RAG with Document Knowledge Base |

---

## 1. Overview

### Current Architecture (Limited)
```
User Question → RAG Search (Metadata Only) → LLM → Response
                     ↓
              Only searches user's
              Salesforce metadata
              + Hardcoded D365 knowledge
```

### New Architecture (Document Learning)
```
User Question → RAG Search (Multi-Source) → LLM → Response
                     ↓
              Searches:
              1. User's Salesforce metadata
              2. Uploaded D365 Documentation PDFs
              3. Migration guides & best practices
```

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                    DOCUMENT LEARNING ARCHITECTURE                                │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│   ┌─────────────────────────────────────────────────────────────────────┐       │
│   │                      ADMIN / DOCUMENT UPLOAD                         │       │
│   │                                                                      │       │
│   │   ┌───────────────┐    ┌───────────────┐    ┌───────────────┐       │       │
│   │   │  PDF Upload   │    │  Web Scraper  │    │  Manual Entry │       │       │
│   │   │  (D365 Docs)  │    │  (MS Docs)    │    │  (Custom KB)  │       │       │
│   │   └───────┬───────┘    └───────┬───────┘    └───────┬───────┘       │       │
│   │           │                    │                    │                │       │
│   │           └────────────────────┼────────────────────┘                │       │
│   │                                ▼                                     │       │
│   │   ┌─────────────────────────────────────────────────────────────┐   │       │
│   │   │              DOCUMENT PROCESSING PIPELINE                    │   │       │
│   │   │                                                              │   │       │
│   │   │   ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌─────────┐  │   │       │
│   │   │   │ Extract  │ → │  Clean   │ → │  Chunk   │ → │ Embed   │  │   │       │
│   │   │   │ Text     │   │  Text    │   │  Text    │   │ Vectors │  │   │       │
│   │   │   └──────────┘   └──────────┘   └──────────┘   └─────────┘  │   │       │
│   │   │                                                              │   │       │
│   │   └─────────────────────────────────────────────────────────────┘   │       │
│   │                                ▼                                     │       │
│   │   ┌─────────────────────────────────────────────────────────────┐   │       │
│   │   │              KNOWLEDGE BASE VECTOR STORE                     │   │       │
│   │   │                                                              │   │       │
│   │   │   ┌──────────────────┐    ┌──────────────────┐              │   │       │
│   │   │   │ D365 Plugin Docs │    │ Power Platform   │              │   │       │
│   │   │   │ (Collection A)   │    │ Docs (Coll. B)   │              │   │       │
│   │   │   └──────────────────┘    └──────────────────┘              │   │       │
│   │   │                                                              │   │       │
│   │   │   ┌──────────────────┐    ┌──────────────────┐              │   │       │
│   │   │   │ Migration Guides │    │ Code Examples    │              │   │       │
│   │   │   │ (Collection C)   │    │ (Collection D)   │              │   │       │
│   │   │   └──────────────────┘    └──────────────────┘              │   │       │
│   │   │                                                              │   │       │
│   │   └─────────────────────────────────────────────────────────────┘   │       │
│   └─────────────────────────────────────────────────────────────────────┘       │
│                                      │                                           │
│                                      │ GLOBAL (Shared across all users)         │
│   ═══════════════════════════════════╪═══════════════════════════════════════   │
│                                      │ PER-TENANT (User-specific)               │
│                                      │                                           │
│   ┌──────────────────────────────────┼──────────────────────────────────────┐   │
│   │                                  ▼                                       │   │
│   │   ┌─────────────────────────────────────────────────────────────────┐   │   │
│   │   │                    USER'S SALESFORCE METADATA                    │   │   │
│   │   │                                                                  │   │   │
│   │   │   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐        │   │   │
│   │   │   │ Org A        │   │ Org B        │   │ Org C        │        │   │   │
│   │   │   │ Metadata     │   │ Metadata     │   │ Metadata     │        │   │   │
│   │   │   └──────────────┘   └──────────────┘   └──────────────┘        │   │   │
│   │   │                                                                  │   │   │
│   │   └─────────────────────────────────────────────────────────────────┘   │   │
│   │                                                                          │   │
│   │   USER QUERY: "How to migrate AccountTrigger to D365 plugin?"           │   │
│   │                                  │                                       │   │
│   │                                  ▼                                       │   │
│   │   ┌─────────────────────────────────────────────────────────────────┐   │   │
│   │   │                    MULTI-SOURCE RAG SEARCH                       │   │   │
│   │   │                                                                  │   │   │
│   │   │   Search 1: User's Metadata ──► "AccountTrigger" source code    │   │   │
│   │   │   Search 2: D365 Plugin Docs ──► IPlugin implementation guide   │   │   │
│   │   │   Search 3: Migration Guides ──► Trigger → Plugin patterns      │   │   │
│   │   │   Search 4: Code Examples ────► C# plugin code samples          │   │   │
│   │   │                                                                  │   │   │
│   │   └─────────────────────────────────────────────────────────────────┘   │   │
│   │                                  │                                       │   │
│   │                                  ▼                                       │   │
│   │   ┌─────────────────────────────────────────────────────────────────┐   │   │
│   │   │                         LLM (GPT-4)                              │   │   │
│   │   │                                                                  │   │   │
│   │   │   Context:                                                       │   │   │
│   │   │   - User's AccountTrigger code                                   │   │   │
│   │   │   - D365 IPlugin documentation                                   │   │   │
│   │   │   - Migration best practices                                     │   │   │
│   │   │   - Similar code examples                                        │   │   │
│   │   │                                                                  │   │   │
│   │   │   → Generates accurate, documentation-backed response            │   │   │
│   │   │                                                                  │   │   │
│   │   └─────────────────────────────────────────────────────────────────┘   │   │
│   └──────────────────────────────────────────────────────────────────────────┘   │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema Changes

### 3.1 New Tables Required

```sql
-- Document Categories (D365 Plugin, Power Automate, Migration Guide, etc.)
CREATE TABLE document_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Uploaded Documents
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Document Info
    name VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    file_type VARCHAR(50) NOT NULL,  -- pdf, docx, md, txt
    file_size INTEGER NOT NULL,
    file_path TEXT,  -- Storage path (S3, local, etc.)
    
    -- Classification
    category_id UUID REFERENCES document_categories(id),
    tags TEXT[],  -- ['plugin', 'c#', 'trigger', 'conversion']
    
    -- Processing Status
    status VARCHAR(50) DEFAULT 'pending',  -- pending, processing, completed, failed
    chunk_count INTEGER DEFAULT 0,
    error_message TEXT,
    
    -- Metadata
    source_url TEXT,  -- If scraped from web
    version VARCHAR(50),  -- Document version (e.g., "D365 v9.2")
    
    -- Access Control
    is_global BOOLEAN DEFAULT true,  -- Available to all tenants
    uploaded_by UUID REFERENCES users(id),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE
);

-- Document Chunks (for vector search)
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    
    -- Chunk Content
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64),  -- For deduplication
    
    -- Chunk Metadata
    section_title TEXT,
    page_number INTEGER,
    
    -- Vector Embedding
    embedding VECTOR(1536),  -- For pgvector, or store as JSON array
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(document_id, chunk_index)
);

-- Indexes
CREATE INDEX idx_documents_category ON documents(category_id);
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_document_chunks_document ON document_chunks(document_id);
CREATE INDEX idx_document_chunks_embedding ON document_chunks USING ivfflat (embedding vector_cosine_ops);
```

### 3.2 Pre-populated Categories

```sql
INSERT INTO document_categories (name, description) VALUES
('D365 Plugin Development', 'IPlugin interface, plugin registration, execution context'),
('D365 Entity & Fields', 'Entity metadata, column types, relationships'),
('D365 SDK & API', 'Organization service, Web API, QueryExpression, FetchXML'),
('Power Automate', 'Cloud flows, Dataverse connector, triggers, actions'),
('Power Apps', 'Model-driven apps, canvas apps, custom pages'),
('Migration Guides', 'SF to D365 migration patterns, best practices'),
('Code Examples', 'C# plugin samples, conversion examples'),
('Salesforce Reference', 'Apex, SOQL, triggers, flows documentation');
```

---

## 4. Document Processing Service (Python)

### 4.1 New Files Structure

```
apps/ai-service/
├── app/
│   ├── services/
│   │   ├── document_processor.py    # NEW: PDF processing
│   │   ├── document_chunker.py      # NEW: Text chunking
│   │   ├── document_store.py        # NEW: Document vector store
│   │   └── ...
│   ├── api/
│   │   ├── documents.py             # NEW: Document upload API
│   │   └── ...
│   └── ...
└── requirements.txt                  # Add PDF libraries
```

### 4.2 Dependencies to Add

```txt
# Add to requirements.txt

# PDF Processing
pypdf==4.0.1
pdfplumber==0.10.3
pymupdf==1.23.8

# Document Processing
python-docx==1.1.0
beautifulsoup4==4.12.3
markdown==3.5.1

# Text Processing
tiktoken==0.5.2
langchain-text-splitters==0.0.1
unstructured==0.12.0

# Vector Store (if using Postgres with pgvector)
pgvector==0.2.4
```

### 4.3 Document Processor Service

```python
# apps/ai-service/app/services/document_processor.py

import io
import hashlib
from typing import List, Dict, Any, Optional
from pathlib import Path
import logging

import pypdf
import pdfplumber
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings

from app.config import settings

logger = logging.getLogger(__name__)


class DocumentProcessor:
    """Process uploaded documents (PDF, DOCX, etc.) into chunks with embeddings"""
    
    def __init__(self):
        self.embeddings = OpenAIEmbeddings(
            model=settings.openai_embedding_model,
            openai_api_key=settings.openai_api_key,
        ) if settings.openai_api_key else None
        
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
            separators=["\n\n", "\n", ". ", " ", ""]
        )
    
    async def process_pdf(
        self,
        file_content: bytes,
        filename: str,
        document_id: str,
        category: str = None,
    ) -> Dict[str, Any]:
        """
        Process a PDF file into searchable chunks
        
        Args:
            file_content: Raw PDF bytes
            filename: Original filename
            document_id: Database document ID
            category: Document category for metadata
        
        Returns:
            Dict with processing results
        """
        logger.info(f"Processing PDF: {filename}")
        
        try:
            # Extract text from PDF
            text_content = await self._extract_pdf_text(file_content)
            
            if not text_content.strip():
                return {
                    "success": False,
                    "error": "No text content found in PDF",
                    "chunks": []
                }
            
            # Clean and normalize text
            cleaned_text = self._clean_text(text_content)
            
            # Split into chunks
            chunks = self._create_chunks(cleaned_text, filename, category)
            
            # Generate embeddings
            if self.embeddings:
                chunks = await self._add_embeddings(chunks)
            
            logger.info(f"Created {len(chunks)} chunks from {filename}")
            
            return {
                "success": True,
                "chunk_count": len(chunks),
                "chunks": chunks,
                "text_length": len(cleaned_text),
            }
            
        except Exception as e:
            logger.error(f"PDF processing error: {e}")
            return {
                "success": False,
                "error": str(e),
                "chunks": []
            }
    
    async def _extract_pdf_text(self, file_content: bytes) -> str:
        """Extract text from PDF using multiple methods for best results"""
        
        text_parts = []
        
        # Method 1: pdfplumber (better for tables and structured content)
        try:
            with pdfplumber.open(io.BytesIO(file_content)) as pdf:
                for page_num, page in enumerate(pdf.pages):
                    page_text = page.extract_text() or ""
                    if page_text.strip():
                        text_parts.append(f"[Page {page_num + 1}]\n{page_text}")
                    
                    # Extract tables if present
                    tables = page.extract_tables()
                    for table in tables:
                        table_text = self._format_table(table)
                        if table_text:
                            text_parts.append(table_text)
        except Exception as e:
            logger.warning(f"pdfplumber extraction failed: {e}")
        
        # Method 2: pypdf as fallback
        if not text_parts:
            try:
                reader = pypdf.PdfReader(io.BytesIO(file_content))
                for page_num, page in enumerate(reader.pages):
                    page_text = page.extract_text() or ""
                    if page_text.strip():
                        text_parts.append(f"[Page {page_num + 1}]\n{page_text}")
            except Exception as e:
                logger.warning(f"pypdf extraction failed: {e}")
        
        return "\n\n".join(text_parts)
    
    def _format_table(self, table: List[List]) -> str:
        """Format extracted table as markdown"""
        if not table or not table[0]:
            return ""
        
        lines = []
        # Header
        header = " | ".join(str(cell or "") for cell in table[0])
        lines.append(f"| {header} |")
        lines.append("|" + "|".join(["---"] * len(table[0])) + "|")
        
        # Rows
        for row in table[1:]:
            row_text = " | ".join(str(cell or "") for cell in row)
            lines.append(f"| {row_text} |")
        
        return "\n".join(lines)
    
    def _clean_text(self, text: str) -> str:
        """Clean and normalize extracted text"""
        import re
        
        # Remove excessive whitespace
        text = re.sub(r'\n{3,}', '\n\n', text)
        text = re.sub(r' {2,}', ' ', text)
        
        # Remove page headers/footers patterns
        text = re.sub(r'\[Page \d+\]\s*\n+', '\n', text)
        
        # Remove non-printable characters
        text = ''.join(char for char in text if char.isprintable() or char in '\n\t')
        
        return text.strip()
    
    def _create_chunks(
        self,
        text: str,
        filename: str,
        category: str = None
    ) -> List[Dict[str, Any]]:
        """Split text into chunks with metadata"""
        
        # Use LangChain text splitter
        texts = self.text_splitter.split_text(text)
        
        chunks = []
        for idx, chunk_text in enumerate(texts):
            # Generate content hash for deduplication
            content_hash = hashlib.md5(chunk_text.encode()).hexdigest()
            
            # Extract section title if present
            section_title = None
            lines = chunk_text.split('\n')
            for line in lines[:3]:
                if line.strip() and len(line.strip()) < 100:
                    section_title = line.strip()
                    break
            
            chunks.append({
                "chunk_index": idx,
                "content": chunk_text,
                "content_hash": content_hash,
                "section_title": section_title,
                "metadata": {
                    "source": filename,
                    "category": category,
                    "chunk_index": idx,
                    "total_chunks": len(texts),
                }
            })
        
        return chunks
    
    async def _add_embeddings(self, chunks: List[Dict]) -> List[Dict]:
        """Generate embeddings for chunks"""
        
        if not self.embeddings:
            return chunks
        
        try:
            texts = [c["content"] for c in chunks]
            
            # Process in batches
            batch_size = 100
            all_embeddings = []
            
            for i in range(0, len(texts), batch_size):
                batch = texts[i:i + batch_size]
                batch_embeddings = await self.embeddings.aembed_documents(batch)
                all_embeddings.extend(batch_embeddings)
            
            # Add embeddings to chunks
            for chunk, embedding in zip(chunks, all_embeddings):
                chunk["embedding"] = embedding
            
            return chunks
            
        except Exception as e:
            logger.error(f"Embedding generation failed: {e}")
            return chunks


# Singleton instance
document_processor = DocumentProcessor()
```

### 4.4 Document Store Service

```python
# apps/ai-service/app/services/document_store.py

from typing import List, Dict, Any, Optional
import logging
from langchain_openai import OpenAIEmbeddings

from app.config import settings

logger = logging.getLogger(__name__)


class DocumentStore:
    """
    Vector store for uploaded documents (Global Knowledge Base)
    Separate from per-tenant metadata store
    """
    
    def __init__(self):
        self.embeddings = OpenAIEmbeddings(
            model=settings.openai_embedding_model,
            openai_api_key=settings.openai_api_key,
        ) if settings.openai_api_key else None
    
    async def search(
        self,
        query: str,
        categories: List[str] = None,
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Search documents by semantic similarity
        
        Args:
            query: Search query
            categories: Filter by document categories
            top_k: Number of results to return
        
        Returns:
            List of matching chunks with scores
        """
        
        if not self.embeddings:
            return self._keyword_search(query, categories, top_k)
        
        try:
            # Generate query embedding
            query_embedding = await self.embeddings.aembed_query(query)
            
            # Search in database (pseudo-code - adapt to your DB)
            # Using pgvector or similar
            results = await self._vector_search(
                query_embedding,
                categories,
                top_k
            )
            
            return results
            
        except Exception as e:
            logger.error(f"Document search error: {e}")
            return self._keyword_search(query, categories, top_k)
    
    async def _vector_search(
        self,
        embedding: List[float],
        categories: List[str],
        top_k: int
    ) -> List[Dict]:
        """Vector similarity search using pgvector"""
        
        # SQL query for pgvector
        # This is pseudo-code - implement based on your database
        query = """
            SELECT 
                dc.id,
                dc.content,
                dc.section_title,
                d.name as document_name,
                cat.name as category,
                1 - (dc.embedding <=> $1::vector) as similarity
            FROM document_chunks dc
            JOIN documents d ON dc.document_id = d.id
            LEFT JOIN document_categories cat ON d.category_id = cat.id
            WHERE d.status = 'completed'
            AND ($2::text[] IS NULL OR cat.name = ANY($2))
            ORDER BY dc.embedding <=> $1::vector
            LIMIT $3
        """
        
        # Execute query and return results
        # results = await db.fetch(query, embedding, categories, top_k)
        
        return []  # Placeholder
    
    def _keyword_search(
        self,
        query: str,
        categories: List[str],
        top_k: int
    ) -> List[Dict]:
        """Fallback keyword search"""
        
        # Implement full-text search
        # Using PostgreSQL full-text search or similar
        
        return []  # Placeholder


# Singleton
document_store = DocumentStore()
```

---

## 5. Updated RAG Service (Multi-Source)

```python
# apps/ai-service/app/services/rag.py (Updated)

from typing import List, Dict, Any
from app.services.vectorstore import VectorStoreManager  # Tenant metadata
from app.services.document_store import document_store   # Global documents

class RAGService:
    """Updated RAG service with multi-source retrieval"""
    
    async def chat(
        self,
        org_id: str,
        message: str,
        history: List[Dict] = None
    ) -> Dict[str, Any]:
        """Process chat with multi-source context"""
        
        # 1. Search user's Salesforce metadata (tenant-specific)
        metadata_results = VectorStoreManager.search(org_id, message, k=5)
        
        # 2. Search global D365 documentation
        doc_results = await document_store.search(
            query=message,
            categories=self._determine_categories(message),
            top_k=5
        )
        
        # 3. Combine contexts
        context = self._build_context(metadata_results, doc_results)
        
        # 4. Generate response with LLM
        response = await self._generate_response(message, context, history)
        
        # 5. Return with sources
        sources = self._extract_sources(metadata_results, doc_results)
        
        return {
            "response": response,
            "sources": sources,
            "metadata_sources": [r["metadata"]["name"] for r in metadata_results],
            "documentation_sources": [r["document_name"] for r in doc_results],
        }
    
    def _determine_categories(self, query: str) -> List[str]:
        """Determine which document categories to search based on query"""
        
        query_lower = query.lower()
        categories = []
        
        if any(w in query_lower for w in ['plugin', 'iplugin', 'c#', 'csharp']):
            categories.append('D365 Plugin Development')
            categories.append('Code Examples')
        
        if any(w in query_lower for w in ['entity', 'field', 'column', 'table']):
            categories.append('D365 Entity & Fields')
        
        if any(w in query_lower for w in ['query', 'fetchxml', 'api', 'sdk']):
            categories.append('D365 SDK & API')
        
        if any(w in query_lower for w in ['flow', 'automate', 'automation']):
            categories.append('Power Automate')
        
        if any(w in query_lower for w in ['migrate', 'convert', 'migration']):
            categories.append('Migration Guides')
            categories.append('Code Examples')
        
        # If no specific category, search all
        return categories if categories else None
    
    def _build_context(
        self,
        metadata_results: List[Dict],
        doc_results: List[Dict]
    ) -> str:
        """Build combined context from multiple sources"""
        
        parts = []
        
        # User's metadata context
        if metadata_results:
            parts.append("## Your Salesforce Metadata\n")
            for r in metadata_results[:3]:
                parts.append(f"### {r['chunk']['type']}: {r['chunk']['metadata'].get('name', 'Unknown')}")
                parts.append(r['chunk']['text'][:1000])
                parts.append("")
        
        # D365 Documentation context
        if doc_results:
            parts.append("\n## D365 Documentation Reference\n")
            for r in doc_results[:3]:
                parts.append(f"### From: {r.get('document_name', 'Documentation')}")
                if r.get('section_title'):
                    parts.append(f"**Section:** {r['section_title']}")
                parts.append(r['content'][:1000])
                parts.append("")
        
        return "\n".join(parts)
```

---

## 6. API Endpoints for Document Upload

```python
# apps/ai-service/app/api/documents.py

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from typing import List, Optional
import uuid

from app.services.document_processor import document_processor
from app.models.response import DocumentUploadResponse

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_document(
    file: UploadFile = File(...),
    category: str = Form(...),
    tags: Optional[str] = Form(None),  # Comma-separated tags
    # user = Depends(get_current_admin_user),  # Admin only
):
    """
    Upload a document (PDF) for knowledge base
    Admin endpoint - requires authentication
    """
    
    # Validate file type
    allowed_types = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]
    if file.content_type not in allowed_types:
        raise HTTPException(400, f"File type {file.content_type} not supported")
    
    # Validate file size (max 50MB)
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(400, "File too large. Maximum size is 50MB")
    
    # Create document record
    document_id = str(uuid.uuid4())
    
    # Process document
    result = await document_processor.process_pdf(
        file_content=content,
        filename=file.filename,
        document_id=document_id,
        category=category,
    )
    
    if not result["success"]:
        raise HTTPException(500, result.get("error", "Processing failed"))
    
    # Save chunks to database
    # await save_chunks(document_id, result["chunks"])
    
    return DocumentUploadResponse(
        document_id=document_id,
        filename=file.filename,
        chunk_count=result["chunk_count"],
        status="completed",
    )


@router.get("/")
async def list_documents(
    category: Optional[str] = None,
    status: Optional[str] = None,
):
    """List all documents in knowledge base"""
    
    # Query database
    # documents = await get_documents(category, status)
    
    return {"documents": []}


@router.delete("/{document_id}")
async def delete_document(document_id: str):
    """Delete a document and its chunks"""
    
    # Delete from database
    # await delete_document_and_chunks(document_id)
    
    return {"message": "Document deleted"}


@router.post("/bulk-upload")
async def bulk_upload_documents(
    files: List[UploadFile] = File(...),
    category: str = Form(...),
):
    """Upload multiple documents at once"""
    
    results = []
    for file in files:
        content = await file.read()
        document_id = str(uuid.uuid4())
        
        result = await document_processor.process_pdf(
            file_content=content,
            filename=file.filename,
            document_id=document_id,
            category=category,
        )
        
        results.append({
            "filename": file.filename,
            "success": result["success"],
            "chunk_count": result.get("chunk_count", 0),
            "error": result.get("error"),
        })
    
    return {"results": results}
```

---

## 7. Admin UI for Document Management

### 7.1 Document Upload Page

```typescript
// apps/web/src/app/(app)/admin/documents/page.tsx

'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, File, Trash2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const CATEGORIES = [
  { value: 'D365 Plugin Development', label: 'D365 Plugin Development' },
  { value: 'D365 Entity & Fields', label: 'D365 Entity & Fields' },
  { value: 'D365 SDK & API', label: 'D365 SDK & API' },
  { value: 'Power Automate', label: 'Power Automate' },
  { value: 'Migration Guides', label: 'Migration Guides' },
  { value: 'Code Examples', label: 'Code Examples' },
];

export default function DocumentsPage() {
  const [category, setCategory] = useState('');
  const [uploading, setUploading] = useState(false);
  const [documents, setDocuments] = useState([]);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (!category) {
      alert('Please select a category first');
      return;
    }

    setUploading(true);
    
    for (const file of acceptedFiles) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', category);
      
      try {
        const res = await fetch('/api/documents/upload', {
          method: 'POST',
          body: formData,
        });
        
        if (!res.ok) throw new Error('Upload failed');
        
        // Refresh document list
        // fetchDocuments();
      } catch (error) {
        console.error('Upload error:', error);
      }
    }
    
    setUploading(false);
  }, [category]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
    },
    maxSize: 50 * 1024 * 1024, // 50MB
  });

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Knowledge Base Documents</h1>
      
      {/* Upload Section */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Upload Documents</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map(cat => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
              isDragActive ? 'border-primary bg-primary/5' : 'border-gray-300'
            }`}
          >
            <input {...getInputProps()} />
            <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
            {isDragActive ? (
              <p>Drop the PDF files here...</p>
            ) : (
              <div>
                <p className="text-lg mb-2">Drag & drop PDF files here</p>
                <p className="text-sm text-gray-500">or click to select files</p>
              </div>
            )}
          </div>
          
          {uploading && (
            <div className="mt-4 flex items-center justify-center">
              <RefreshCw className="h-5 w-5 animate-spin mr-2" />
              Uploading and processing...
            </div>
          )}
        </CardContent>
      </Card>
      
      {/* Documents List */}
      <Card>
        <CardHeader>
          <CardTitle>Uploaded Documents</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {documents.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                No documents uploaded yet
              </p>
            ) : (
              documents.map((doc: any) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between p-3 rounded-lg border"
                >
                  <div className="flex items-center">
                    <File className="h-5 w-5 mr-3 text-red-500" />
                    <div>
                      <p className="font-medium">{doc.name}</p>
                      <p className="text-sm text-gray-500">
                        {doc.category} • {doc.chunk_count} chunks
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

---

## 8. Recommended D365 Documents to Upload

| Category | Documents to Upload |
|----------|-------------------|
| **D365 Plugin Development** | Plugin Development Guide PDF, IPlugin Reference |
| **D365 SDK & API** | Dataverse Web API Guide, QueryExpression Reference |
| **Power Automate** | Dataverse Connector Guide, Flow Best Practices |
| **Migration Guides** | SF to D365 Migration Whitepaper, Field Mapping Guide |
| **Code Examples** | C# Plugin Samples, SOQL to FetchXML Examples |

---

## 9. Summary of Changes

| Component | Changes Required |
|-----------|-----------------|
| **Database** | Add `documents`, `document_chunks`, `document_categories` tables |
| **AI Service** | Add document processor, document store, update RAG |
| **API** | Add document upload endpoints |
| **Frontend** | Add admin document management UI |
| **Vector Store** | Support multi-source search (metadata + docs) |

---

## 10. Benefits of This Architecture

1. **Accurate D365 Knowledge** - Learns from official Microsoft documentation
2. **Up-to-date Information** - Upload new docs when D365 updates
3. **Custom Knowledge** - Add your own migration guides and best practices
4. **Better Code Conversion** - Reference real C# examples from docs
5. **Multi-Source RAG** - Combines user's metadata with global knowledge

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-4A-Migration-Knowledge-Base.md](./Phase-4A-Migration-Knowledge-Base.md) |
| Parent | [Phase-4-Python-AI-Service.md](./Phase-4-Python-AI-Service.md) |
