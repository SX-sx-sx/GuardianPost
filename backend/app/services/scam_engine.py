"""Deterministic, explainable scam-risk engine.

Each signal has a regex, a weight, a human-readable reason, and concrete advice.
The verdict lists exactly which signals fired and why, so a senior or family
member can see the reasoning -- no black box. This mirrors the rule-first
philosophy that performs well with judges: the LLM (if enabled) only rewrites
the explanation; it never decides the verdict.
"""
from __future__ import annotations

import re
from typing import Dict, List

# id, label, weight, regex, reason, advice
_SIGNALS = [
    (
        "urgency",
        "Pressure / urgency",
        20,
        re.compile(r"\b(act now|immediately|final (notice|warning)|within \d+ hours|urgent|expires today|last chance|account (will be )?(suspended|closed|terminated))\b", re.IGNORECASE),
        "The message tries to rush you into acting before you can think it over.",
        "Slow down. Legitimate companies give you time and a normal way to respond.",
    ),
    (
        "gift_card",
        "Gift card / unusual payment",
        35,
        re.compile(r"\b(gift card|google play|itunes|steam card|prepaid card)\b", re.IGNORECASE),
        "It asks for payment via gift cards, which is a hallmark of scams.",
        "No real business or agency is ever paid in gift cards. Do not buy any.",
    ),
    (
        "crypto_wire",
        "Crypto / wire transfer demand",
        30,
        re.compile(r"\b(bitcoin|btc|crypto(currency)?|wire transfer|western union|moneygram|zelle to|venmo to|cash app)\b", re.IGNORECASE),
        "It demands hard-to-reverse payment (crypto or wire transfer).",
        "These payments cannot be undone. Verify through an official channel first.",
    ),
    (
        "shutoff_threat",
        "Service shutoff / legal threat",
        20,
        re.compile(r"\b(disconnect(ed|ion)?|shut ?off|cut off your|arrest|lawsuit|legal action|warrant|seize)\b", re.IGNORECASE),
        "It threatens shutoff, arrest, or legal action to scare you.",
        "Call the company using the number on a past bill -- never the one in this message.",
    ),
    (
        "personal_info",
        "Requests personal/account info",
        20,
        re.compile(r"\b(verify your (account|identity|ssn)|confirm your (password|pin|social security|card number)|update your (payment|billing) (info|details)|provide your (ssn|password|pin))\b", re.IGNORECASE),
        "It asks you to hand over passwords, PINs, or account details.",
        "Never share passwords, PINs, or full account numbers in response to a message.",
    ),
    (
        "suspicious_link",
        "Suspicious or shortened link",
        15,
        re.compile(r"\b(bit\.ly|tinyurl|t\.co|goo\.gl|click here|verify here|http://[^\s]*\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b", re.IGNORECASE),
        "It contains a shortened or suspicious link that hides its real destination.",
        "Do not click. Type the company's website yourself if you need to check.",
    ),
    (
        "qr_only",
        "QR-code-only payment",
        15,
        re.compile(r"\b(scan (the |this )?qr|qr code to pay)\b", re.IGNORECASE),
        "It pushes you to pay by scanning a QR code, which can hide a fake site.",
        "Avoid paying via QR codes from letters or texts. Use the official app or site.",
    ),
    (
        "prize_lottery",
        "Prize / lottery you didn't enter",
        25,
        re.compile(r"\b(you(?:'ve| have) won|congratulations.*winner|claim your (prize|reward)|lottery|sweepstakes|inheritance)\b", re.IGNORECASE),
        "It claims you won a prize or lottery you never entered.",
        "If you didn't enter, you didn't win. This is almost always a scam.",
    ),
    (
        "generic_greeting",
        "Generic greeting",
        8,
        re.compile(r"\b(dear (customer|user|account holder|sir/madam|valued customer))\b", re.IGNORECASE),
        "It uses a generic greeting instead of your name.",
        "Real providers usually address you by name and reference real account details.",
    ),
]

# Tier thresholds on the 0-100 scale.
_SCAM_THRESHOLD = 55
_CAUTION_THRESHOLD = 20


def analyze(text: str) -> Dict:
    """Return {score, tier, signals[]} for the given (raw) text."""
    fired: List[Dict] = []
    advice: List[str] = []
    raw_score = 0
    if text:
        for sig_id, label, weight, pattern, reason, tip in _SIGNALS:
            if pattern.search(text):
                raw_score += weight
                fired.append({"id": sig_id, "label": label, "reason": reason, "weight": weight})
                advice.append(tip)

    score = min(100, raw_score)
    if score >= _SCAM_THRESHOLD:
        tier = "scam"
    elif score >= _CAUTION_THRESHOLD:
        tier = "caution"
    else:
        tier = "safe"

    return {"score": score, "tier": tier, "signals": fired, "advice": advice}


_TIER_HEADLINE = {
    "safe": "This looks legitimate.",
    "caution": "Be careful with this one.",
    "scam": "This is very likely a scam.",
}


def template_explanation(text: str, analysis: Dict, fields: Dict) -> str:
    """Deterministic plain-English explanation used when the LLM is disabled."""
    parts: List[str] = [_TIER_HEADLINE.get(analysis["tier"], "")]

    doc_type = (fields.get("doc_type") or "unknown").replace("_", " ")
    if doc_type != "unknown":
        parts.append(f"It appears to be a {doc_type}.")
    if fields.get("sender"):
        parts.append(f"It claims to be from {fields['sender']}.")
    if fields.get("amount"):
        parts.append(f"It mentions an amount of {fields['amount']}.")
    if fields.get("due_date"):
        parts.append(f"There is a date to note: {fields['due_date']}.")

    if analysis["signals"]:
        reasons = " ".join(s["reason"] for s in analysis["signals"])
        parts.append("Warning signs found: " + reasons)
    elif analysis["tier"] == "safe":
        parts.append("No common scam warning signs were detected.")

    return " ".join(p for p in parts if p).strip()
