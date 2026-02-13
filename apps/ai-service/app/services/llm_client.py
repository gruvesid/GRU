"""
Dynamic LLM client factory.
Supports OpenAI, Anthropic, Cohere, and Google Gemini via their OpenAI-compatible endpoints.
"""
import logging
from typing import Optional, Dict, Any, List
from openai import AsyncOpenAI

logger = logging.getLogger(__name__)

# Provider → base_url mapping (for OpenAI-compatible endpoints)
PROVIDER_ENDPOINTS = {
    "openai": "https://api.openai.com/v1",
    "anthropic": "https://api.anthropic.com/v1",
    "cohere": "https://api.cohere.com/compatibility/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
}


def get_llm_client(
    provider: Optional[str] = None,
    api_key: Optional[str] = None,
    fallback_client: Optional[AsyncOpenAI] = None,
) -> Optional[AsyncOpenAI]:
    """
    Build an AsyncOpenAI-compatible client for the given provider.
    Falls back to the default client if no override is provided.
    """
    if not provider or not api_key:
        return fallback_client

    base_url = PROVIDER_ENDPOINTS.get(provider)
    if not base_url:
        logger.warning(f"Unknown LLM provider: {provider}, falling back to default")
        return fallback_client

    if provider == "anthropic":
        # Anthropic needs extra headers for OpenAI-compatible mode
        return AsyncOpenAI(
            api_key=api_key,
            base_url=base_url,
            default_headers={"anthropic-version": "2023-06-01"},
        )

    return AsyncOpenAI(api_key=api_key, base_url=base_url)


async def llm_chat_completion(
    client: AsyncOpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    temperature: float = 0.7,
    max_tokens: int = 2000,
) -> str:
    """
    Unified chat completion call that works across all supported providers
    via the OpenAI-compatible API. Returns only the text content.
    """
    response = await client.chat.completions.create(
        model=model,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    return response.choices[0].message.content


async def llm_chat_completion_with_usage(
    client: AsyncOpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    temperature: float = 0.7,
    max_tokens: int = 2000,
) -> Dict[str, Any]:
    """
    Same as llm_chat_completion but also returns token usage.
    """
    response = await client.chat.completions.create(
        model=model,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    content = response.choices[0].message.content
    usage = {
        "input_tokens": getattr(response.usage, "prompt_tokens", 0) if response.usage else 0,
        "output_tokens": getattr(response.usage, "completion_tokens", 0) if response.usage else 0,
        "model": model,
    }
    return {"content": content, "usage": usage}
