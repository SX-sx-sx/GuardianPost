"""Phishing drill scenarios — single source for simulate API and seed data."""
from __future__ import annotations

from typing import Dict, List

# id → human label + practice message shown on member Check page
DRILL_TEMPLATES: Dict[str, Dict[str, str]] = {
    "utility": {
        "label": "Utility shutoff",
        "message": "URGENT: Power shutoff today unless you Zelle $487 to MikeRepair88. Reply PAID when done.",
    },
    "irs": {
        "label": "IRS threat",
        "message": "IRS FINAL NOTICE: Warrant issued. Buy $500 Apple Gift Card and text codes to 555-0199.",
    },
    "grandparent": {
        "label": "Grandparent scam",
        "message": "Grandma it's me — car accident, need $800 wired now. Don't tell Dad.",
    },
    "package": {
        "label": "Fake package fee",
        "message": "USPS: Package held. Pay $1.99 fee at http://pay-usps-fee.co to release.",
    },
    "medicare": {
        "label": "Medicare equipment",
        "message": "Medicare Benefits: Free back brace approved. Confirm SSN and Medicare number to ship today.",
    },
    "bank": {
        "label": "Bank fraud alert",
        "message": "Chase Fraud Alert: $892 charge attempted. Call 888-555-0142 immediately to secure your account.",
    },
    "subscription": {
        "label": "Subscription renewal",
        "message": "Your Norton subscription renewed for $399.99. Call 855-555-0198 within 24 hours to cancel.",
    },
    "crypto": {
        "label": "Crypto pump DM",
        "message": "VIP crypto group: 300% gain by Friday. Send $200 USDT to wallet 0xFAKE… to unlock signals.",
    },
    "job": {
        "label": "Fake job offer",
        "message": "Congrats! Remote assistant role $500/week. We'll mail a check — buy supplies and Zelle back the extra.",
    },
    "prize": {
        "label": "Prize / lottery",
        "message": "CONGRATULATIONS! You won a $50,000 sweepstakes. Pay $299 processing fee to claim your prize.",
    },
    "tech": {
        "label": "Tech support",
        "message": "Microsoft Security: Virus detected on your PC. Call 800-555-0177 now or data will be deleted.",
    },
    "social": {
        "label": "Social media phishing",
        "message": "Instagram: Your account will be deleted in 24h. Verify at instagrarn-security.com/login now.",
    },
    "romance": {
        "label": "Romance emergency",
        "message": "Honey I'm overseas and my card was blocked. Can you wire $1,200 today? I'll pay you back Friday.",
    },
    "qr": {
        "label": "QR parking scam",
        "message": "City Parking: Scan QR on meter sticker to pay $2.50 — sticker links to a fake payment page.",
    },
}


def drill_type_list() -> List[Dict[str, str]]:
    return [{"id": k, "label": v["label"]} for k, v in DRILL_TEMPLATES.items()]


def drill_message(scam_type: str) -> str:
    entry = DRILL_TEMPLATES.get(scam_type) or DRILL_TEMPLATES["utility"]
    return entry["message"]


def drill_label(scam_type: str) -> str:
    entry = DRILL_TEMPLATES.get(scam_type) or DRILL_TEMPLATES["utility"]
    return entry["label"]
