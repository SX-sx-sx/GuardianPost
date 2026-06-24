"""Optional LLM layer — hybrid router + deterministic fallbacks.

Verdicts come from scam_engine (regex/rules). LLM only rephrases explanations
or generates Academy / analysis JSON when enabled.
"""
from __future__ import annotations

import logging
from typing import Dict, List, Optional

from app.config import get_settings
from app.services.llm_router import get_router

logger = logging.getLogger("guardianpost.llm")

_SYSTEM_PROMPT = (
    "You are GuardianPost, a calm assistant that helps people of all ages — kids, "
    "teens, adults, and seniors — and their families understand bills, messages, "
    "and scams. Explain in short, warm, plain sentences appropriate to the reader. "
    "Never ask for personal information. The scam verdict and warning signs are "
    "already decided by a rules engine and are final — do not contradict them. "
    "Only rewrite the explanation clearly and suggest safe next steps. "
    "Write plain prose only: no markdown, no bullet symbols, no asterisks, no "
    "pound signs, no backticks, no numbered lists. Use natural sentences."
)


def _strip_markdown(text: str) -> str:
    """Remove common markdown artifacts that LLMs emit despite instructions."""
    import re
    text = re.sub(r"^\s*#{1,6}\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"\*{1,3}([^*]+)\*{1,3}", r"\1", text)
    text = re.sub(r"`{1,3}[^`]*`{1,3}", "", text)
    text = re.sub(r"^\s*[-*+]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\s*\d+\.\s+", "", text, flags=re.MULTILINE)
    return text.strip()


def llm_status() -> Dict:
    """Health / debug payload for hybrid LLM routing."""
    settings = get_settings()
    router = get_router()
    return {
        "enabled": settings.enable_llm,
        "mode": settings.llm_provider,
        "any_provider": router.openrouter_available or router.ollama_available,
        "providers": router.provider_info(),
    }


def _any_llm_available() -> bool:
    router = get_router()
    return router.openrouter_available or router.ollama_available


def _complete(task_type: str, system: str, user: str, *, timeout: float) -> Optional[str]:
    settings = get_settings()
    if not settings.enable_llm or not _any_llm_available():
        return None

    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]
    provider = settings.llm_provider.lower()

    try:
        if provider == "openrouter":
            return get_router().complete_single("openrouter", messages, timeout=timeout)
        if provider == "ollama":
            return get_router().complete_single("ollama", messages, timeout=timeout)
        # hybrid (default): task-aware routing + failover
        return get_router().complete(task_type, messages, timeout=timeout)
    except Exception as exc:
        logger.warning("LLM call failed (%s).", exc)
        return None


_MAX_PROMPT_TEXT = 8_000

def _build_user_prompt(redacted_text: str, analysis: Dict, fields: Dict) -> str:
    signals = "; ".join(s["label"] + ": " + s["reason"] for s in analysis.get("signals", [])) or "none"
    safe_text = redacted_text[:_MAX_PROMPT_TEXT]
    return (
        f"Verdict: {analysis['tier']} (risk score {analysis['score']}/100).\n"
        f"Document type: {fields.get('doc_type')}\n"
        f"Apparent sender: {fields.get('sender')}\n"
        f"Amount: {fields.get('amount')} | Date: {fields.get('due_date')}\n"
        f"Warning signs detected: {signals}\n\n"
        f"Redacted text:\n{safe_text}\n\n"
        "Write 2-4 short sentences explaining what this is and what to do next."
    )


def explain(redacted_text: str, analysis: Dict, fields: Dict) -> Optional[str]:
    """Warm explanation rewrite — fast text task (OpenRouter-first in hybrid mode)."""
    result = _complete(
        "text",
        _SYSTEM_PROMPT,
        _build_user_prompt(redacted_text, analysis, fields),
        timeout=60.0,
    )
    return _strip_markdown(result) if result else None


def chat(system: str, user: str) -> Optional[str]:
    """Structured JSON generation — local Ollama-first in hybrid mode."""
    return _complete("json", system, user, timeout=90.0)
