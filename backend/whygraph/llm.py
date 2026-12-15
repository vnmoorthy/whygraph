"""Answer synthesis through the configured OpenAI-compatible endpoint.

Novita (default), OpenAI and local Ollama all speak the OpenAI chat API, so one
client covers them. Every benchmark arm uses this same model and prompt; only
the retrieved memory context differs.
"""

from __future__ import annotations

import json
import re
import time

from openai import AsyncOpenAI

from .settings import PROVIDER

_client = AsyncOpenAI(
    base_url=PROVIDER.base_url,
    api_key=PROVIDER.api_key or "missing-key",
    timeout=90.0,
    max_retries=1,
)


class LLMError(RuntimeError):
    pass


def _parse_json(text: str) -> dict:
    text = (text or "").strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.S)
    try:
        val = json.loads(text)
        return val if isinstance(val, dict) else {"answer": str(val)}
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", text, flags=re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except json.JSONDecodeError:
                pass
    return {"answer": text}


async def chat_json(system: str, user: str, max_tokens: int = 900) -> tuple[dict, int]:
    """Return (parsed JSON object, latency ms)."""
    t0 = time.perf_counter()
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    try:
        try:
            resp = await _client.chat.completions.create(
                model=PROVIDER.chat_model,
                messages=messages,
                temperature=0,
                max_tokens=max_tokens,
                response_format={"type": "json_object"},
            )
        except Exception as exc:  # noqa: BLE001 - some models reject response_format
            if "response_format" not in str(exc) and "json" not in str(exc).lower():
                raise
            resp = await _client.chat.completions.create(
                model=PROVIDER.chat_model, messages=messages, temperature=0, max_tokens=max_tokens
            )
    except Exception as exc:  # noqa: BLE001
        raise LLMError(f"LLM call to {PROVIDER.label} failed: {type(exc).__name__}") from exc
    content = resp.choices[0].message.content or ""
    # Reasoning models may wrap thoughts in <think> tags.
    content = re.sub(r"<think>.*?</think>", "", content, flags=re.S)
    return _parse_json(content), int((time.perf_counter() - t0) * 1000)
