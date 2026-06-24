"""Lightweight document classification and field extraction.

Deterministic and explainable: keyword buckets for type, regex for amount and
due date, and a small brand list for the apparent sender.
"""
from __future__ import annotations

import re
from typing import Dict, List, Optional

_TYPE_KEYWORDS: Dict[str, List[str]] = {
    "utility_bill": ["electric", "electricity", "gas bill", "water bill", "utility", "kwh", "meter", "energy bill"],
    "medical_bill": ["medical", "hospital", "clinic", "patient", "copay", "insurance claim", "explanation of benefits", "eob"],
    "bank_notice": ["bank", "checking", "savings", "overdraft", "debit", "credit card statement", "wire transfer"],
    "government": ["irs", "tax", "social security", "ssa", "medicare", "court", "dmv", "benefit"],
    "insurance": ["policy", "premium", "deductible", "coverage", "claim number"],
    "phishing_message": ["verify your account", "click here", "suspended", "gift card", "bitcoin", "wire the", "act now", "final notice", "package could not be delivered"],
}

_AMOUNT_RE = re.compile(r"(?:USD|US\$|\$|£|€|Rs\.?|INR)\s?\d[\d,]*(?:\.\d{2})?", re.IGNORECASE)
_DUE_RE = re.compile(
    r"(?:due(?:\s+by| date| on)?|pay by|deadline|before)\s*:?\s*"
    r"([A-Z][a-z]+\.?\s+\d{1,2}(?:,?\s*\d{4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
    re.IGNORECASE,
)
_BRANDS = [
    "PG&E", "ConEd", "Con Edison", "Duke Energy", "National Grid", "AT&T", "Verizon",
    "Comcast", "Xfinity", "IRS", "Social Security", "Medicare", "Amazon", "USPS",
    "FedEx", "UPS", "Bank of America", "Chase", "Wells Fargo", "Citibank", "PayPal",
    "Netflix", "Microsoft", "Apple",
]


def _detect_type(text: str) -> str:
    lower = text.lower()
    best_type = "unknown"
    best_hits = 0
    for doc_type, keywords in _TYPE_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in lower)
        if hits > best_hits:
            best_hits = hits
            best_type = doc_type
    return best_type


def _detect_sender(text: str) -> Optional[str]:
    for brand in _BRANDS:
        if brand.lower() in text.lower():
            return brand
    m = re.search(r"(?:from|sender)\s*:?\s*([A-Z][A-Za-z0-9&.\s]{2,40})", text)
    if m:
        return m.group(1).strip().rstrip(".")
    return None


def classify(text: str) -> Dict[str, Optional[str]]:
    if not text:
        return {"doc_type": "unknown", "amount": None, "due_date": None, "sender": None}
    amount_match = _AMOUNT_RE.search(text)
    due_match = _DUE_RE.search(text)
    return {
        "doc_type": _detect_type(text),
        "amount": amount_match.group(0) if amount_match else None,
        "due_date": due_match.group(1).strip() if due_match else None,
        "sender": _detect_sender(text),
    }
