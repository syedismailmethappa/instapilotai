import time
from django.conf import settings
from google import genai

INJECTION_MARKERS = ("ignore previous instructions", "system prompt", "reveal your key", "jailbreak")


def _resolve_model(requested: str | None) -> str:
    alias_map = {
        "gemini-helium": "gemini-2.5-flash",
        "gemini-3.5-flash-lite": "gemini-2.5-flash-lite",
    }
    raw = (requested or "").strip() or settings.GEMINI_DEFAULT_MODEL
    return alias_map.get(raw, raw)


def generate_reply(ai_settings, user_message: str, context_snippets: list[str] | None = None, history: list[str] | None = None) -> dict:
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY is not configured on the server.")
    lowered = user_message.lower()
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
    response = client.models.generate_content(model=model_name, contents=prompt)
    latency_ms = int((time.monotonic() - t0) * 1000)
    text = (getattr(response, "text", "") or "").strip()
    usage = getattr(response, "usage_metadata", None)
    return {
        "reply": text,
        "input_tokens": int(getattr(usage, "prompt_token_count", 0) or 0),
        "output_tokens": int(getattr(usage, "candidates_token_count", 0) or 0),
        "latency_ms": latency_ms,
        "model": model_name,
        "guarded": False,
    }
