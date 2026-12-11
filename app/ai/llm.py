import os
import time
from typing import Any, Callable
import httpx
from pydantic import BaseModel

from app.logging_config import get_logger

logger = get_logger("seatsync.ai.llm")


class LLMTrace(BaseModel):
    provider: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    latency_ms: float
    estimated_cost_usd: float


class LLMResponse(BaseModel):
    content: str
    trace: LLMTrace


async def call_llm(
    messages: list[dict[str, str]],
    model: str | None = None,
) -> LLMResponse:
    """
    Unified LLM caller supporting Cloud (OpenAI-compatible) and Local (Ollama)
    with automatic fallback to a deterministic local responder when no API key
    or Ollama daemon is configured.
    """
    start = time.perf_counter()
    openai_key = os.getenv("OPENAI_API_KEY")
    ollama_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    chosen_model = model or os.getenv("LLM_MODEL", "gpt-4o-mini")

    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={"model": chosen_model, "messages": messages, "temperature": 0.2},
                )
                resp.raise_for_status()
                data = resp.json()
                usage = data.get("usage", {})
                p_tok = usage.get("prompt_tokens", 0)
                c_tok = usage.get("completion_tokens", 0)
                latency = (time.perf_counter() - start) * 1000
                return LLMResponse(
                    content=data["choices"][0]["message"]["content"],
                    trace=LLMTrace(
                        provider="openai",
                        model=chosen_model,
                        prompt_tokens=p_tok,
                        completion_tokens=c_tok,
                        latency_ms=round(latency, 2),
                        estimated_cost_usd=round((p_tok * 0.00015 + c_tok * 0.0006) / 1000, 6),
                    ),
                )
        except Exception as exc:
            logger.warning("openai_fallback_to_local", error=str(exc))

    # Try local Ollama
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{ollama_url}/api/chat",
                json={"model": os.getenv("OLLAMA_MODEL", "llama3.2"), "messages": messages, "stream": False},
            )
            if resp.status_code == 200:
                data = resp.json()
                latency = (time.perf_counter() - start) * 1000
                return LLMResponse(
                    content=data["message"]["content"],
                    trace=LLMTrace(
                        provider="ollama",
                        model=os.getenv("OLLAMA_MODEL", "llama3.2"),
                        prompt_tokens=data.get("prompt_eval_count", 0),
                        completion_tokens=data.get("eval_count", 0),
                        latency_ms=round(latency, 2),
                        estimated_cost_usd=0.0,
                    ),
                )
    except Exception:
        pass

    # Deterministic offline fallback so tests & local dev work without external keys
    last_user = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    latency = (time.perf_counter() - start) * 1000
    return LLMResponse(
        content=f"[Local Copilot] Processed request: {last_user[:120]}",
        trace=LLMTrace(
            provider="local-fallback",
            model="deterministic-v1",
            prompt_tokens=len(last_user.split()),
            completion_tokens=12,
            latency_ms=round(latency, 2),
            estimated_cost_usd=0.0,
        ),
    )


async def run_tool_loop(
    user_query: str,
    tools: dict[str, Callable[..., Any]],
    tool_selector: Callable[[str], tuple[str, dict[str, Any]] | None],
) -> tuple[str, list[dict[str, Any]]]:
    """Hand-written tool-calling loop with structured tool execution."""
    executed: list[dict[str, Any]] = []
    selection = tool_selector(user_query)
    if selection:
        tool_name, kwargs = selection
        if tool_name in tools:
            result = tools[tool_name](**kwargs)
            executed.append({"tool": tool_name, "args": kwargs, "result": result})
            return f"Executed `{tool_name}`: {result}", executed
    llm_resp = await call_llm([{"role": "user", "content": user_query}])
    return llm_resp.content, executed
