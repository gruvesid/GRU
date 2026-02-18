import json
import logging
from typing import List, Dict, Any, Optional, AsyncGenerator
from openai import AsyncOpenAI

from app.config import settings
from app.services.vectorstore import vector_store, get_store_for_request
from app.services.document_store import document_store
from app.services.llm_client import get_llm_client, llm_chat_completion_with_usage, llm_chat_completion_stream
from app.adapters import get_adapter, BaseCRMAdapter

logger = logging.getLogger(__name__)

BASE_SYSTEM_PROMPT = """You are an expert Salesforce migration assistant.
You help users migrate from Salesforce to {target_crm}.

## Your Capabilities
1. Analyze Salesforce metadata (Objects, Fields, Apex, Triggers, Flows)
2. Provide target CRM equivalents and mappings
3. Convert code when the target CRM supports it
4. Generate migration plans
5. Answer questions about both platforms

{crm_specific_prompt}

## Response Guidelines
- Use the target CRM's terminology
- Provide specific object/field mappings
- Explain automation alternatives
- Include code examples if applicable
- Be specific and reference the user's actual metadata when available
- Use markdown formatting for readability
"""


class RAGService:
    """RAG-based chat service with LLM"""

    def __init__(self):
        self.client = None
        if settings.openai_api_key:
            self.client = AsyncOpenAI(api_key=settings.openai_api_key)

    async def chat(
        self,
        org_id: str,
        message: str,
        history: List[Dict[str, str]] = None,
        target_crm: str = "dynamics365",
        llm_provider: Optional[str] = None,
        llm_api_key: Optional[str] = None,
        llm_model: Optional[str] = None,
        org_name: Optional[str] = None,
        vector_config: Optional[Any] = None,
    ) -> Dict[str, Any]:
        """Process a chat message with RAG context"""

        # Get adapter for target CRM
        adapter = get_adapter(target_crm)
        store = get_store_for_request(vector_config)

        # Search for relevant metadata (graceful fallback if vector DB unavailable)
        try:
            search_results = store.search(org_id, message, k=5, org_name=org_name)
        except Exception as e:
            logger.warning(f"Vector store search failed (chat will continue without RAG context): {e}")
            search_results = []

        # Search target CRM documentation
        doc_results = document_store.search(
            query=message,
            categories=[target_crm],
            top_k=3,
        )

        # Build context from search results
        context = self._build_context(search_results)
        doc_context = self._build_doc_context(doc_results)

        # Build system prompt with adapter-specific content
        system_prompt = BASE_SYSTEM_PROMPT.format(
            target_crm=adapter.display_name,
            crm_specific_prompt=adapter.get_system_prompt(),
        )

        # Build messages
        messages = [{"role": "system", "content": system_prompt}]

        if context:
            messages.append({
                "role": "system",
                "content": f"## User's Salesforce Metadata Context\n{context}",
            })

        if doc_context:
            messages.append({
                "role": "system",
                "content": f"## {adapter.display_name} Documentation\n{doc_context}",
            })

        # Add history
        if history:
            for msg in history[-10:]:  # Last 10 messages
                messages.append({
                    "role": msg.get("role", "user"),
                    "content": msg.get("content", ""),
                })

        # Add current message
        messages.append({"role": "user", "content": message})

        # Resolve LLM client: user override → default
        client = get_llm_client(llm_provider, llm_api_key, self.client)
        model = llm_model or settings.openai_chat_model

        # Generate response
        usage = None
        if client:
            try:
                result = await llm_chat_completion_with_usage(
                    client=client,
                    model=model,
                    messages=messages,
                    temperature=0.7,
                    max_tokens=2000,
                )
                answer = result["content"]
                usage = result.get("usage")
            except Exception as e:
                logger.error(f"LLM error ({llm_provider or 'openai'}): {e}")
                answer = f"I apologize, but I'm having trouble generating a response. Error: {str(e)}"
        else:
            answer = (
                "No LLM provider configured. "
                "Please add an LLM provider in Connect LLM settings, "
                "or set OPENAI_API_KEY in your environment variables.\n\n"
                f"Your question: {message}\n\n"
                f"Context found: {len(search_results)} relevant metadata items."
            )

        # Extract sources
        sources = [
            {
                "type": r.get("metadata", {}).get("type", "unknown"),
                "name": r.get("metadata", {}).get("name", "Unknown"),
            }
            for r in search_results
        ]

        response = {
            "response": answer,
            "sources": sources,
            "target_crm": adapter.display_name,
        }
        if usage:
            response["usage"] = usage

        return response

    async def chat_stream(
        self,
        org_id: str,
        message: str,
        history: List[Dict[str, str]] = None,
        target_crm: str = "dynamics365",
        llm_provider: Optional[str] = None,
        llm_api_key: Optional[str] = None,
        llm_model: Optional[str] = None,
        org_name: Optional[str] = None,
        vector_config: Optional[Any] = None,
    ) -> AsyncGenerator[str, None]:
        """Streaming chat with RAG context. Yields SSE-formatted events."""

        adapter = get_adapter(target_crm)
        store = get_store_for_request(vector_config)

        # Search for relevant metadata (graceful fallback if vector DB unavailable)
        try:
            search_results = store.search(org_id, message, k=5, org_name=org_name)
        except Exception as e:
            logger.warning(f"Vector store search failed (streaming chat will continue without RAG context): {e}")
            search_results = []
        doc_results = document_store.search(query=message, categories=[target_crm], top_k=3)

        # Extract sources and emit as first event
        sources = [
            {
                "type": r.get("metadata", {}).get("type", "unknown"),
                "name": r.get("metadata", {}).get("name", "Unknown"),
            }
            for r in search_results
        ]
        yield f"data: {json.dumps({'type': 'sources', 'sources': sources, 'target_crm': adapter.display_name})}\n\n"

        # Build context
        context = self._build_context(search_results)
        doc_context = self._build_doc_context(doc_results)

        system_prompt = BASE_SYSTEM_PROMPT.format(
            target_crm=adapter.display_name,
            crm_specific_prompt=adapter.get_system_prompt(),
        )

        messages = [{"role": "system", "content": system_prompt}]
        if context:
            messages.append({"role": "system", "content": f"## User's Salesforce Metadata Context\n{context}"})
        if doc_context:
            messages.append({"role": "system", "content": f"## {adapter.display_name} Documentation\n{doc_context}"})
        if history:
            for msg in history[-10:]:
                messages.append({"role": msg.get("role", "user"), "content": msg.get("content", "")})
        messages.append({"role": "user", "content": message})

        # Resolve LLM client
        client = get_llm_client(llm_provider, llm_api_key, self.client)
        model = llm_model or settings.openai_chat_model

        if not client:
            no_llm_msg = (
                "No LLM provider configured. "
                "Please add an LLM provider in Connect LLM settings."
            )
            yield f"data: {json.dumps({'type': 'chunk', 'content': no_llm_msg})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'usage': {'input_tokens': 0, 'output_tokens': 0, 'model': 'none'}, 'full_content': no_llm_msg})}\n\n"
            return

        try:
            async for event in llm_chat_completion_stream(
                client=client,
                model=model,
                messages=messages,
                temperature=0.7,
                max_tokens=2000,
            ):
                yield event
        except Exception as e:
            logger.error(f"Streaming chat error ({llm_provider or 'openai'}): {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    def _build_context(self, results: List[Dict]) -> str:
        """Build context string from search results"""
        if not results:
            return ""

        parts = []
        for r in results[:5]:
            meta = r.get("metadata", {})
            text = r.get("text", "")
            parts.append(f"### {meta.get('type', 'item').title()}: {meta.get('name', 'Unknown')}\n{text[:500]}")

        return "\n\n".join(parts)

    def _build_doc_context(self, results: List[Dict]) -> str:
        """Build context from document store results"""
        if not results:
            return ""

        parts = []
        for r in results[:3]:
            title = r.get("section_title", "Document")
            content = r.get("content", "")[:500]
            parts.append(f"### {title}\n{content}")

        return "\n\n".join(parts)


# Singleton
rag_service = RAGService()
