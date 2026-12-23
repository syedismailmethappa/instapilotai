import logging
import time
from django.conf import settings
from google import genai

logger = logging.getLogger("apps.ai")

INJECTION_MARKERS = ("ignore previous instructions", "system prompt", "reveal your key", "jailbreak")
_TRANSIENT_MARKERS = ("timeout", "timed out", "temporarily", "unavailable", "rate limit", "429", "500", "502", "503", "504", "connection")


def is_ai_configured() -> bool:
    return bool((getattr(settings, "GEMINI_API_KEY", "") or "").strip())


def _resolve_model(requested: str | None) -> str:
    alias_map = {
        "gemini-helium": "gemini-2.5-flash",
        "gemini-3.5-flash-lite": "gemini-2.5-flash-lite",
    }
    raw = (requested or "").strip() or settings.GEMINI_DEFAULT_MODEL
    return alias_map.get(raw, raw)


def _is_transient_ai_error(exc: Exception) -> bool:
    name = type(exc).__name__.lower()
    msg = str(exc).lower()
    if any(k in name for k in ("timeout", "connection", "unavailable")):
        return True
    return any(k in msg for k in _TRANSIENT_MARKERS)


def generate_reply(
    ai_settings,
    user_message: str,
    context_snippets: list[str] | None = None,
    history: list[str] | None = None,
    *,
    max_retries: int = 2,
) -> dict:
    if not is_ai_configured():
        raise RuntimeError("GEMINI_API_KEY is not configured on the server.")
    lowered = (user_message or "").lower()
    if any(m in lowered for m in INJECTION_MARKERS):
        return {
            "reply": "I can help with product questions, pricing, shipping, and support for this business. How can I assist you?",
            "input_tokens": 0,
            "output_tokens": 0,
            "latency_ms": 0,
            "model": _resolve_model(ai_settings.model),
            "guarded": True,
        }

    client = genai.Client(api_key=settings.GEMINI_API_KEY)
    model_name = _resolve_model(ai_settings.model)
    parts = [
        f"You are an Instagram customer support assistant for {ai_settings.business_name or 'this business'}.",
        f"Tone: {ai_settings.tone}. Reply length: {ai_settings.reply_length}. Language: {ai_settings.language}.",
    ]
    if ai_settings.business_description:
        parts.append(f"Business Info: {ai_settings.business_description}")
    if ai_settings.system_prompt:
        parts.append(f"System Prompt: {ai_settings.system_prompt}")
    if ai_settings.custom_instructions:
        parts.append(f"Custom Instructions: {ai_settings.custom_instructions}")
    if ai_settings.restricted_topics:
        parts.append(f"Do not make promises or give advice about: {ai_settings.restricted_topics}")
    if context_snippets:
        parts.append("Knowledge Base Context:\n" + "\n\n".join(context_snippets))
    if history:
        parts.append("Recent Conversation:\n" + "\n".join(history[-8:]))

    prompt = "\n\n".join(parts) + f"\n\nCustomer message: {user_message}\nReply:"
    t0 = time.monotonic()
    last_exc: Exception | None = None
    response = None
    for attempt in range(max_retries + 1):
        try:
            response = client.models.generate_content(model=model_name, contents=prompt)
            break
        except Exception as exc:
            last_exc = exc
            if attempt < max_retries and _is_transient_ai_error(exc):
                logger.warning(
                    "ai.generate_retry model=%s attempt=%d exc=%s",
                    model_name,
                    attempt + 1,
                    type(exc).__name__,
                )
                time.sleep(0.3 * (attempt + 1))
                continue
            raise
    if response is None and last_exc is not None:
        raise last_exc

    latency_ms = int((time.monotonic() - t0) * 1000)
    text = (getattr(response, "text", "") or "").strip()
    if not text:
        raise RuntimeError("Gemini returned an empty reply.")
    usage = getattr(response, "usage_metadata", None)
    return {
        "reply": text,
        "input_tokens": int(getattr(usage, "prompt_token_count", 0) or 0),
        "output_tokens": int(getattr(usage, "candidates_token_count", 0) or 0),
        "latency_ms": latency_ms,
        "model": model_name,
        "guarded": False,
    }
