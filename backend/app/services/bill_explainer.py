"""Plain-English bill breakdown for legitimate-looking documents."""
from __future__ import annotations

import re
from typing import Dict, List, Optional

_LINE_RE = re.compile(
    r"(?P<label>[A-Za-z][A-Za-z\s/&\-]{2,40})\s+[\$]?(?P<amount>\d{1,3}(?:,\d{3})*(?:\.\d{2})?)",
    re.MULTILINE,
)


def explain_bill(text: str, fields: Dict, tier: str) -> Optional[Dict]:
    """Return bill breakdown when doc looks like a bill and isn't a clear scam."""
    if tier == "scam":
        return None
    doc_type = fields.get("doc_type") or "unknown"
    if doc_type not in ("utility_bill", "medical_bill", "insurance", "government", "bank_notice", "unknown"):
        return None

    lines: List[Dict] = []
    for m in _LINE_RE.finditer(text):
        label = m.group("label").strip()
        if len(label) < 3 or label.lower() in ("total", "page"):
            continue
        lines.append({
            "label": label.title(),
            "amount": f"${m.group('amount')}",
            "note": _line_note(label, doc_type),
        })
        if len(lines) >= 6:
            break

    summary_parts = []
    if fields.get("amount"):
        summary_parts.append(f"Total due: {fields['amount']}")
    if fields.get("due_date"):
        summary_parts.append(f"Pay by: {fields['due_date']}")
    if fields.get("sender"):
        summary_parts.append(f"From: {fields['sender']}")

    dispute_hint = None
    if doc_type == "medical_bill":
        dispute_hint = "If a charge looks wrong, call the hospital billing department and ask for an itemized statement."
    elif doc_type == "utility_bill":
        dispute_hint = "Compare usage to last month. Unusual spikes may mean a leak or estimated read — call customer service."
    elif tier == "caution":
        dispute_hint = "Verify this bill is real before paying — call the company using the number on their official website."

    if not summary_parts and not lines:
        return None

    return {
        "summary": " · ".join(summary_parts) if summary_parts else "Bill details extracted from your document.",
        "line_items": lines,
        "dispute_hint": dispute_hint,
        "is_likely_legitimate": tier == "safe",
    }


def _line_note(label: str, doc_type: str) -> str:
    low = label.lower()
    if "tax" in low or "fee" in low:
        return "Government or service fee — verify on official site."
    if "insurance" in low or "copay" in low:
        return "Insurance portion — check if already covered."
    if "usage" in low or "kwh" in low:
        return "Usage charge based on meter reading."
    if doc_type == "medical_bill":
        return "Medical service charge — ask for codes if unclear."
    return "Review this line against your records."
