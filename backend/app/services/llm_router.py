"""Dual-provider LLM routing (Prompt Arena–style hybrid).

Routes by task type for best latency:
  - text  → OpenRouter primary (fast explanations)
  - json  → Ollama primary (structured Academy / analysis output)

Tracks rolling latency and error rate; swaps providers or fails over automatically.
"""
from __future__ import annotations

import logging
import time
from collections import deque
from dataclasses import dataclass
from typing import Any, Deque, Dict, List, Optional, Tuple

import httpx

from app.config import get_settings

logger = logging.getLogger("guardianpost.llm_router")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
LATENCY_THRESHOLD = 45.0
ERROR_RATE_THRESHOLD = 0.5
HISTORY_SIZE = 20


@dataclass
class ProviderInfo:
    name: str
    available: bool
    model: str


class ResponseTimeTracker:
    def __init__(self, window: int = HISTORY_SIZE) -> None:
        self._window = window
        self._data: Dict[str, Deque[Tuple[float, bool]]] = {}

    def _key(self, provider: str, task_type: str) -> str:
        return f"{provider}:{task_type}"

    def record(self, provider: str, task_type: str, duration: float, success: bool) -> None:
        k = self._key(provider, task_type)
        if k not in self._data:
            self._data[k] = deque(maxlen=self._window)
        self._data[k].append((duration, success))
        tag = "OK" if success else "FAIL"
        logger.info("llm_router | %s | %s | %.1fs | %s", provider, task_type, duration, tag)

    def avg_latency(self, provider: str, task_type: str) -> float:
        entries = self._data.get(self._key(provider, task_type))
        if not entries:
            return 0.0
        return sum(d for d, _ in entries) / len(entries)

    def error_rate(self, provider: str, task_type: str) -> float:
        entries = self._data.get(self._key(provider, task_type))
        if not entries:
            return 0.0
        return sum(1 for _, ok in entries if not ok) / len(entries)

    def stats(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for k in self._data:
            provider, task_type = k.split(":", 1)
            out[k] = {
                "avg_latency": round(self.avg_latency(provider, task_type), 2),
                "error_rate": round(self.error_rate(provider, task_type), 3),
                "samples": len(self._data[k]),
            }
        return out


class LLMRouter:
    def __init__(self) -> None:
        settings = get_settings()
        self.openrouter_key = (settings.openrouter_api_key or "").strip()
        self.ollama_base = (settings.ollama_base_url or "").strip().rstrip("/")
        self.openrouter_model = settings.llm_openrouter_model
        self.ollama_model = settings.llm_model
        self.latency_threshold = settings.llm_latency_threshold
        self.error_rate_threshold = settings.llm_error_rate_threshold
        self.tracker = ResponseTimeTracker()
        avail = []
        if self.openrouter_key:
            avail.append("openrouter")
        if self.ollama_base:
            avail.append("ollama")
        logger.info("LLMRouter ready — providers: %s", avail or ["none"])

    @property
    def openrouter_available(self) -> bool:
        return bool(self.openrouter_key)

    @property
    def ollama_available(self) -> bool:
        return bool(self.ollama_base)

    def provider_info(self) -> Dict[str, Any]:
        return {
            "openrouter": {"available": self.openrouter_available, "model": self.openrouter_model},
            "ollama": {"available": self.ollama_available, "model": self.ollama_model},
            "stats": self.tracker.stats(),
        }

    def _pick_primary(self, task_type: str) -> str:
        if task_type == "text":
            primary, fallback = "openrouter", "ollama"
        else:
            primary, fallback = "ollama", "openrouter"

        if not self._available(primary):
            return fallback if self._available(fallback) else primary

        avg = self.tracker.avg_latency(primary, task_type)
        err = self.tracker.error_rate(primary, task_type)
        if (avg > self.latency_threshold or err > self.error_rate_threshold) and self._available(fallback):
            logger.info(
                "llm_router | switching %s from %s to %s (avg=%.1fs, err=%.2f)",
                task_type,
                primary,
                fallback,
                avg,
                err,
            )
            return fallback
        return primary

    def _available(self, name: str) -> bool:
        return self.openrouter_available if name == "openrouter" else self.ollama_available

    def _fallback(self, task_type: str, primary: str) -> Optional[str]:
        other = "ollama" if primary == "openrouter" else "openrouter"
        return other if self._available(other) else None

    def complete(
        self,
        task_type: str,
        messages: List[Dict[str, str]],
        *,
        timeout: float = 90.0,
    ) -> Optional[str]:
        """Run chat completion; returns None if no provider is configured."""
        primary = self._pick_primary(task_type)
        if not self._available(primary):
            return None

        t0 = time.monotonic()
        try:
            content = self._call(primary, messages, timeout=timeout)
            self.tracker.record(primary, task_type, time.monotonic() - t0, True)
            return content
        except Exception as primary_err:
            self.tracker.record(primary, task_type, time.monotonic() - t0, False)
            logger.warning("llm_router | primary %s failed: %s", primary, primary_err)
            fb = self._fallback(task_type, primary)
            if fb:
                t1 = time.monotonic()
                try:
                    content = self._call(fb, messages, timeout=timeout)
                    self.tracker.record(fb, task_type, time.monotonic() - t1, True)
                    logger.info("llm_router | fallback %s succeeded", fb)
                    return content
                except Exception as fb_err:
                    self.tracker.record(fb, task_type, time.monotonic() - t1, False)
                    logger.warning("llm_router | fallback %s failed: %s", fb, fb_err)
            return None

    def complete_single(
        self,
        provider: str,
        messages: List[Dict[str, str]],
        *,
        timeout: float = 90.0,
    ) -> Optional[str]:
        if not self._available(provider):
            return None
        t0 = time.monotonic()
        try:
            content = self._call(provider, messages, timeout=timeout)
            self.tracker.record(provider, "single", time.monotonic() - t0, True)
            return content
        except Exception as exc:
            self.tracker.record(provider, "single", time.monotonic() - t0, False)
            logger.warning("llm_router | %s failed: %s", provider, exc)
            return None

    def _call(self, provider: str, messages: List[Dict[str, str]], *, timeout: float) -> str:
        if provider == "openrouter":
            return self._openrouter(messages, timeout=timeout)
        return self._ollama(messages, timeout=timeout)

    def _openrouter(self, messages: List[Dict[str, str]], *, timeout: float) -> str:
        if not self.openrouter_key:
            raise RuntimeError("OpenRouter not configured")
        payload = {"model": self.openrouter_model, "messages": messages}
        headers = {"Authorization": f"Bearer {self.openrouter_key}"}
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(OPENROUTER_URL, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        content = (data["choices"][0]["message"]["content"] or "").strip()
        if not content:
            raise RuntimeError("OpenRouter returned empty content")
        return content

    def _ollama(self, messages: List[Dict[str, str]], *, timeout: float) -> str:
        if not self.ollama_base:
            raise RuntimeError("Ollama not configured")
        payload = {"model": self.ollama_model, "stream": False, "messages": messages}
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(f"{self.ollama_base}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()
        content = (data.get("message", {}).get("content") or "").strip()
        if not content:
            raise RuntimeError("Ollama returned empty content")
        return content


_router: Optional[LLMRouter] = None


def get_router() -> LLMRouter:
    global _router
    if _router is None:
        _router = LLMRouter()
    return _router


def reset_router() -> None:
    """For tests — force re-read of settings."""
    global _router
    _router = None
