"""Numbered 'what to do now' steps after a check — tier + doc_type aware."""
from __future__ import annotations

from typing import Dict, List

_REPORT_URL = "https://reportfraud.ftc.gov"

_OFFICIAL_STEPS = {
    "scam": [
        "Stop — do not pay, click links, or share personal information.",
        "Do not reply to the sender. Hang up if it's a phone call.",
        "Call a trusted family member and read them what GuardianPost found.",
        f"Report it at {_REPORT_URL} (free, takes 5 minutes).",
        "Keep the message or photo — do not delete until family confirms.",
    ],
    "caution": [
        "Slow down — do not act until you verify the sender.",
        "Look up the organization's official phone number (not from the letter).",
        "Ask GuardianPost or a family member to double-check before paying.",
        "If it asks for gift cards, wire, or crypto — treat as a scam.",
    ],
    "safe": [
        "This looks like a normal notice — still verify amount and due date.",
        "Add the due date to your calendar or ask family to help track it.",
        "Pay only through the official website or address on the bill.",
        "Keep a copy for your records.",
    ],
}

_BILL_EXTRA = [
    "Compare the amount to your last bill — call the provider if it jumped.",
    "If insurance should cover it, ask family to help review the Explanation of Benefits.",
]


def build_action_steps(analysis: Dict, fields: Dict) -> List[str]:
    tier = analysis.get("tier", "safe")
    steps = list(_OFFICIAL_STEPS.get(tier, _OFFICIAL_STEPS["safe"]))
    doc_type = fields.get("doc_type") or "unknown"
    if tier == "safe" and doc_type in ("utility_bill", "medical_bill", "insurance", "government"):
        steps.extend(_BILL_EXTRA[:2])
    return steps
