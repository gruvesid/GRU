import logging
from typing import List, Dict, Any, Optional
from openai import AsyncOpenAI

from app.config import settings
from app.services.vectorstore import vector_store
from app.services.document_store import document_store
from app.services.llm_client import get_llm_client, llm_chat_completion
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
    ) -> Dict[str, Any]:
        """Process a chat message with RAG context"""

        # Get adapter for target CRM
        adapter = get_adapter(target_crm)

        # Search for relevant metadata
        search_results = vector_store.search(org_id, message, k=5)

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
        if client:
            try:
                answer = await llm_chat_completion(
                    client=client,
                    model=model,
                    messages=messages,
                    temperature=0.7,
                    max_tokens=2000,
                )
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

        return {
            "response": answer,
            "sources": sources,
            "target_crm": adapter.display_name,
        }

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
