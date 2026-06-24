"""PII redaction.

Runs AFTER signal detection so the scam engine can see links and payment
strings, but BEFORE anything is persisted or sent to an LLM. The raw text is
never stored; only this redacted form is.
"""
from __future__ import annotations

import re
from typing import List, Tuple

# Order matters: more specific patterns first.
_PATTERNS = [
    ("SSN", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("CARD", re.compile(r"\b(?:\d[ -]?){13,16}\b")),
    ("EMAIL", re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")),
    ("PHONE", re.compile(r"(?<!\d)(?:\+?\d{1,3}[ -]?)?(?:\(?\d{3}\)?[ -]?)\d{3}[ -]?\d{4}(?!\d)")),
    ("URL", re.compile(r"\bhttps?://[^\s]+|\bwww\.[^\s]+", re.IGNORECASE)),
    ("ACCOUNT", re.compile(r"\b(?:acct|account|a/c|policy|ref)[#:\s]*\w*\d{4,}\w*\b", re.IGNORECASE)),
    ("LONGNUM", re.compile(r"\b\d{6,}\b")),
    ("ZIP_ADDR", re.compile(r"\b\d{1,5}\s+[A-Za-z0-9.\s]{3,40}\b(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Blvd|Court|Ct)\b", re.IGNORECASE)),
]


def redact(text: str) -> Tuple[str, List[str]]:
    """Return (redacted_text, list_of_pii_types_found)."""
    if not text:
        return "", []
    found: List[str] = []
    redacted = text
    for label, pattern in _PATTERNS:
        if pattern.search(redacted):
            found.append(label)
            redacted = pattern.sub(f"[{label}]", redacted)
    # De-duplicate while preserving order.
    seen = set()
    unique = [f for f in found if not (f in seen or seen.add(f))]
    return redacted, unique
