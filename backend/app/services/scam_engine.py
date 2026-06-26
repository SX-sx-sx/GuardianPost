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
        re.compile(r"\b(act now|right now|immediately|asap|as soon as possible|final (notice|warning)|within (the next )?\d+ (minutes|hours)|in the next \d+ (minutes|hours)|urgent|expires (today|soon)|last chance|account (will be )?(suspended|closed|terminated))\b", re.IGNORECASE),
        "The message tries to rush you into acting before you can think it over.",
        "Slow down. Legitimate companies give you time and a normal way to respond.",
    ),
    (
        "gift_card",
        "Gift card / unusual payment",
        48,
        re.compile(r"\b(gift\s?cards?|google play|itunes|apple cards?|steam cards?|prepaid cards?|amazon cards?)\b", re.IGNORECASE),
        "It asks for payment via gift cards, which is a hallmark of scams.",
        "No real business or agency is ever paid in gift cards. Do not buy any.",
    ),
    (
        "crypto_wire",
        "Crypto / wire transfer demand",
        35,
        re.compile(r"\b(bitcoin|btc|crypto(currency)?|wire transfer|wire (back |me |\$)|wired? (the |\$|money|funds|cash)|western union|moneygram|zelle to|venmo to|cash app)\b", re.IGNORECASE),
        "It demands hard-to-reverse payment (crypto or wire transfer).",
        "These payments cannot be undone. Verify through an official channel first.",
    ),
    (
        "shutoff_threat",
        "Service shutoff / legal threat",
        20,
        re.compile(r"\b(disconnect(ed|ion|s)?|shut ?off|cut off your|arrest(ed|s|ing)?|lawsuits?|legal action|warrants?|seiz(e|ed|ing|ure)|deactivat(e|ed|ing|ion)|suspend(ed|s)? your)\b", re.IGNORECASE),
        "It threatens shutoff, arrest, or legal action to scare you.",
        "Call the company using the number on a past bill -- never the one in this message.",
    ),
    (
        "personal_info",
        "Requests personal/account info",
        25,
        re.compile(r"\b(verify your (account|identity|ssn)|confirm your (password|pin|social security|card number|identity)|update your (payment|billing|card) (info|details|information)|provide your (ssn|password|pin|card number)|confirm your password and card)\b", re.IGNORECASE),
        "It asks you to hand over passwords, PINs, or account details.",
        "Never share passwords, PINs, or full account numbers in response to a message.",
    ),
    (
        "account_suspension",
        "Fake account suspension / lockout",
        22,
        re.compile(r"\b(your (account|card|id|apple id) (has been |is |will be |was )?(locked|limited|suspended|on hold|disabled|restricted|closed|deactivated|frozen)|account (will be )?(suspended|closed|terminated|deleted)|restore (your )?access|reactivate your account|account is on hold|to (avoid|prevent) (permanent )?(suspension|closure|deactivation))\b", re.IGNORECASE),
        "It claims your account is locked or will be closed to pressure you into acting.",
        "Don't use the link. Open the official app or website yourself to check your account.",
    ),
    (
        "gov_threat",
        "Government / SSN threat",
        25,
        re.compile(r"\b(social security number (has been |is )?(suspended|blocked|frozen|deactivated|cancelled|compromised)|your ssn (has been |is )?(suspended|compromised|blocked)|warrant (has been |is )?(issued|out) for your arrest|press \d to (speak|talk|connect|continue)|legal action will be taken|deportation)\b", re.IGNORECASE),
        "It impersonates a government agency and threatens arrest, deportation, or loss of benefits.",
        "Government agencies don't threaten arrest by phone or text. Hang up and verify officially.",
    ),
    (
        "emergency_secrecy",
        "Emergency / secrecy pressure",
        30,
        re.compile(r"\b(don'?t tell (mom|dad|anyone|your (parents|family|mother|father)|the family)|keep this (a )?secret|between us|i'?m in (jail|trouble|the hospital|an accident)|need (money|cash|\$\d|bail)|post(ing)? bail|bail money|in trouble and need)\b", re.IGNORECASE),
        "It manufactures an emergency and demands secrecy so you act before checking.",
        "Hang up and call your loved one directly on a known number. Real emergencies survive a check.",
    ),
    (
        "tech_support",
        "Tech-support / virus scam",
        30,
        re.compile(r"\b(your (computer|device|pc|mac|system) (is |has been |may be )?(infected|compromised|hacked|at risk)|virus(es)? (detected|found|on your)|infected with \d+|call (microsoft|apple|windows|geek squad)( support)?|tech(nical)? support (at|line|number)|do not (log out|turn off|restart|close)|stay on the (line|phone)|unauthorized (charge|transaction).{0,30}(call|do not))\b", re.IGNORECASE),
        "It fakes a security or charge problem to make you call and hand over access or money.",
        "Real companies don't cold-call about viruses. Never call the number or grant remote access.",
    ),
    (
        "smishing_fee",
        "Delivery / toll / small-fee trap",
        28,
        re.compile(r"\b((re-?delivery|redelivery|reshipping) fee|package (is |was )?(held|on hold|pending|undeliverable)|incomplete (delivery )?address|unpaid (toll|fee)|outstanding toll|customs (fee|charge)|small (shipping|redelivery|processing|handling) fee|pay (a )?\$?\d{1,2}(\.\d{2})?\b[^.!?]{0,25}(fee|toll|redeliver|shipping|customs))\b", re.IGNORECASE),
        "It uses a tiny 'fee' for a package, toll, or customs to capture your card details.",
        "Carriers don't text links for small fees. Check tracking on the official site instead.",
    ),
    (
        "job_scam",
        "Job / fake-check scam",
        30,
        re.compile(r"\b((activation|starter|registration|training|processing) fee|pay (a |an )?\$?\d+\b[^.!?]{0,20}(to start|activation|fee|kit|unlock)|earn \$?\d+\s?(/| per )?(day|hr|hour|week)\b|work(ing)? from home[^.!?]{0,30}(fee|pay \$|easy)|deposit [^.!?]{0,30}(wire|send|transfer)[^.!?]{0,10}back|(wire|send|transfer)[^.!?]{0,10}back[^.!?]{0,20}(\$?\d|difference|remainder|balance|extra)|mailed you a[^.!?]{0,15}(check|cheque)|cashier'?s check)\b", re.IGNORECASE),
        "It's a fake job or overpayment scam — upfront fees or a bogus check you must partly return.",
        "Real jobs never charge you or send a check to deposit-and-return. The check will bounce.",
    ),
    (
        "fake_invoice",
        "Fake renewal / invoice",
        24,
        re.compile(r"\b(to (cancel|dispute|stop|refund)[^.!?]{0,25}(call|phone|dial)|(renewed|charged|billed)[^.!?]{0,15}\$\d{2,}[^.!?]{0,30}(call|dispute|cancel)|your (subscription|membership|plan) (has been |was )?(auto-?renewed|charged \$))\b", re.IGNORECASE),
        "It's a fake invoice for something you didn't buy, baiting you to call a scam 'support' number.",
        "Ignore the number in the message. Check real charges on your own bank statement.",
    ),
    (
        "suspicious_link",
        "Suspicious or shortened link",
        18,
        re.compile(r"\b(bit\.ly|tinyurl|t\.co|goo\.gl|tiny\.cc|is\.gd|click here|verify here|tap here|[a-z0-9-]+\.(top|icu|xyz|info|tk|ml|ga|cf|gq|buzz|click|link)\b|http://[^\s]*\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b", re.IGNORECASE),
        "It contains a shortened, look-alike, or suspicious link that hides its real destination.",
        "Do not click. Type the company's website yourself if you need to check.",
    ),
    (
        "qr_only",
        "QR-code payment",
        20,
        re.compile(r"\b(scan (the |this )?qr|qr code to pay|scan to pay)\b", re.IGNORECASE),
        "It pushes you to pay by scanning a QR code, which can hide a fake site.",
        "Avoid paying via QR codes from letters or texts. Use the official app or site.",
    ),
    (
        "advance_fee",
        "Advance-fee / inheritance scam",
        48,
        re.compile(r"\b(next[\s-]?of[\s-]?kin|sole (beneficiary|heir)|unclaimed (fund|funds|estate|inheritance|money|sum)|abandoned (account|fund|funds|sum)|dormant account|(nigerian|crown|royal) prince|i am (a |an |the )?[a-z ]{0,25}(prince|princess|royalty|king|queen|widow|widower|heir|barrister)\b|son of (a |the )?(late |former )?(king|president|chief|prince|businessman|minister)|late (king|president|chief|businessman|dictator|minister|head of state)|(transfer|move|share|claim|receive|disburse)\b[^.!?]{0,30}\d[\d,. ]*\s?(million|billion)|\d[\d,. ]*\s?(million|billion)[^.!?]{0,30}(transfer|to your account|your account|beneficiary|inheritance|fund)|your (share|percentage|portion|cut) of)\b", re.IGNORECASE),
        "It uses a classic advance-fee story — a fortune, inheritance, or fund you must help move.",
        "These 'fortune' offers are always fake. Never send money or details to claim a windfall.",
    ),
    (
        "bank_details",
        "Asks for your bank details",
        25,
        re.compile(r"\b(send|provide|confirm|share|give|forward|email|submit)\s+(me\s+|us\s+)?(your\s+)?(bank\s+)?(account\s+(number|details|info|information)|bank\s+(details|information|account)|routing\s+number|swift\s+code|iban)\b", re.IGNORECASE),
        "It asks you to send your bank account details, which legitimate organizations don't request this way.",
        "Never send your bank account number or details in reply to a message. Contact the company yourself.",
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
_SCAM_THRESHOLD = 42
_CAUTION_THRESHOLD = 18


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
