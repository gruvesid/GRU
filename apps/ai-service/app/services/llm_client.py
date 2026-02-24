"""
Dynamic LLM client factory.
Supports OpenAI, Anthropic, Cohere, and Google Gemini via their OpenAI-compatible endpoints.
"""
import json
import logging
from typing import Optional, Dict, Any, List, AsyncGenerator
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


async def llm_chat_completion_stream(
    client: AsyncOpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    temperature: float = 0.7,
    max_tokens: int = 2000,
) -> AsyncGenerator[str, None]:
    """
    Streaming chat completion that yields SSE-formatted chunks.
    Works across all supported providers via the OpenAI-compatible API.
    """
    full_content = ""
    try:
        stream = await client.chat.completions.create(
            model=model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            stream=True,
            stream_options={"include_usage": True},
        )

        input_tokens = 0
        output_tokens = 0

        async for chunk in stream:
            # Extract usage from final chunk if available
            if chunk.usage:
                input_tokens = chunk.usage.prompt_tokens or 0
                output_tokens = chunk.usage.completion_tokens or 0

            if chunk.choices:
                delta = chunk.choices[0].delta
                if delta and delta.content:
                    full_content += delta.content
                    yield f"data: {json.dumps({'type': 'chunk', 'content': delta.content})}\n\n"

                if chunk.choices[0].finish_reason:
                    break

        # Final done event with usage
        yield f"data: {json.dumps({'type': 'done', 'usage': {'input_tokens': input_tokens, 'output_tokens': output_tokens, 'model': model}, 'full_content': full_content})}\n\n"

    except Exception as e:
        logger.error(f"Streaming error: {e}")
        yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"


async def llm_chat_completion_with_tools(
    client: AsyncOpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    tools: List[Dict[str, Any]],
    temperature: float = 0.3,
    max_tokens: int = 2048,
) -> Dict[str, Any]:
    """
    Chat completion with function/tool calling support.
    If the model returns tool_calls, the caller must execute them, append tool results
    to messages, and call again. This function returns the raw response.
    """
    response = await client.chat.completions.create(
        model=model,
        messages=messages,
        tools=tools,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    msg = response.choices[0].message
    content = msg.content
    tool_calls = getattr(msg, "tool_calls", None) or []
    usage = {
        "input_tokens": getattr(response.usage, "prompt_tokens", 0) if response.usage else 0,
        "output_tokens": getattr(response.usage, "completion_tokens", 0) if response.usage else 0,
        "model": model,
    }
    return {
        "content": content or "",
        "tool_calls": tool_calls,
        "usage": usage,
    }
