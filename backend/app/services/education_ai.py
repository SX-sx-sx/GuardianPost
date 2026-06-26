"""AI + template education content generation for all ages.

When LS_ENABLE_LLM=true, lessons/games/quizzes are generated via the LLM as JSON.
Otherwise, deterministic templates mix static topic pools into fresh dynamic content.
"""
from __future__ import annotations

import json
import random
import uuid
from typing import Any, Dict, List, Optional

from app.services import llm

AGE_LABELS = {
    "kids": "ages 8–12",
    "teens": "ages 13–17",
    "adults": "ages 18–64",
    "seniors": "ages 65+",
    "family": "parents and children together",
    "all": "all ages",
}

TOPICS = {
    "kids": ["free game currency", "stranger DMs", "fake prize texts", "school emergency texts"],
    "teens": ["fake job offers", "Instagram phishing", "crypto pump DMs", "sextortion threats"],
    "adults": ["utility shutoff", "IRS calls", "subscription refund", "fake delivery fees"],
    "seniors": ["grandparent scam calls", "Medicare cards", "prize letters", "romance scams"],
    "family": ["household password rules", "shared scam drills", "when to call the bank"],
    "all": ["phishing links", "password reuse", "QR code stickers", "smishing texts"],
}

_TEMPLATE_SCENARIOS = {
    "kids": [
        (
            "FREE V-BUCKS!!! Click here and enter your Epic login + mom's credit card for 'verification'.",
            ["Real reward", "Scam — tell an adult", "Enter login only"],
            1,
            "Free currency never needs your password or a credit card.",
        ),
        (
            "Your teacher said text this number with your address to get extra homework credit by tonight.",
            ["Send address", "Scam — ask teacher in person", "Send city only"],
            1,
            "Real teachers don't collect addresses through random texts for credit.",
        ),
    ],
    "teens": [
        (
            "Brand ambassador job: $500/week. We send a check — buy supplies and Zelle back the difference.",
            ["Great opportunity", "Fake check scam", "Take check but don't Zelle"],
            1,
            "Overpayment check scams target teens looking for first jobs.",
        ),
    ],
    "adults": [
        (
            "Amazon: Your account charged $892.99. Call 888-555-0199 immediately to dispute.",
            ["Call the number", "Scam — check Amazon app directly", "Share last 4 of SSN"],
            1,
            "Look up orders in the official app — not a number from an email.",
        ),
        (
            "Your Medicare benefits are expiring. Call 1-800-555-0143 to confirm your details and avoid a gap in coverage.",
            ["Call immediately", "Scam — call Medicare directly on their official number", "Give only name and DOB"],
            1,
            "Medicare never calls to ask you to confirm details over the phone to avoid losing coverage.",
        ),
        (
            "IRS FINAL NOTICE: You owe $3,200. A warrant for your arrest will be issued in 24 hours. Pay by wire or gift card.",
            ["Wire money", "Scam — IRS only contacts by mail first", "Ask for badge number"],
            1,
            "The IRS never threatens arrest, demands gift cards, or calls without sending a letter first.",
        ),
    ],
    "seniors": [
        (
            "This is the Social Security office. Your SSN is suspended. Pay $500 in gift cards to reactivate.",
            ["Buy gift cards", "Scam — SSA never calls this way", "Give last 4 digits"],
            1,
            "Social Security does not suspend numbers or demand gift cards by phone.",
        ),
        (
            "Your grandson is in jail in Mexico. I'm his lawyer — wire $2,000 in 2 hours to get him out. Don't tell anyone.",
            ["Wire money quietly", "Scam — call grandson directly first", "Send half now, half later"],
            1,
            "Grandparent scams use secrecy and urgency. Always verify by calling your grandchild directly.",
        ),
        (
            "Congratulations! You've won $50,000. To receive it, pay $299 in processing fees via Western Union.",
            ["Pay the fee", "Scam — you never win a contest you didn't enter", "Ask for a check instead"],
            1,
            "You cannot win a prize you never entered. Legitimate prizes never require upfront fees.",
        ),
    ],
    "family": [
        (
            "Family quiz: Which is ALWAYS safe? A) Pay bail with gift cards B) Verify by calling a saved number C) Share passwords for 'security scans'",
            ["A", "B", "C"],
            1,
            "Calling a saved number is the family verification habit that stops most scams.",
        ),
    ],
    "all": [
        (
            "Your package is held. Pay $3.99 customs fee here: http://track-parcel-fee.biz/confirm",
            ["Pay the fee", "Scam — check retailer tracking directly", "Enter card on any tracking site"],
            1,
            "Unexpected small fees on sketchy domains are smishing bait.",
        ),
    ],
}


def _age_label(age_band: str) -> str:
    return AGE_LABELS.get(age_band, "all ages")


_TOPIC_RED_FLAGS = {
    "gift card": "Any demand for payment by gift card is always a scam — no legitimate business or government agency uses gift cards.",
    "irs": "Real IRS contact starts with a letter by mail, never a threatening phone call or demand for gift cards.",
    "medicare": "Medicare and Social Security never call out of the blue to ask you to confirm details or pay fees.",
    "lottery": "You cannot win a prize you never entered. Upfront fees to claim prizes are always scams.",
    "bank": "Your bank will never ask for your full password or PIN by phone, text, or email.",
    "delivery": "Unexpected small fees to release packages are smishing bait — check the retailer's official site directly.",
    "romance": "Anyone you've met only online who asks for money or gift cards is almost certainly a scammer.",
    "tech support": "Real tech companies never call you about a virus on your computer. You must initiate support.",
}

_TOPIC_YOUR_MOVES = {
    "gift card": "Refuse. Hang up or delete the message. Tell a family member what happened.",
    "irs": "Do not call back. Look up the IRS number at IRS.gov and call that number only.",
    "bank": "Hang up. Call the number on the back of your card. Do not use any number from the message.",
    "delivery": "Go directly to the retailer's website or app. Never click a link in a text about a package.",
    "romance": "Stop sending money immediately. Talk to a family member or trusted friend before sending anything.",
    "tech support": "Close the window. Do not call the number on screen. Restart your device if needed.",
}

def _template_lesson(topic: str, age_band: str) -> Dict[str, Any]:
    label = _age_label(age_band)
    topic_lower = topic.lower()
    red_flags = next(
        (v for k, v in _TOPIC_RED_FLAGS.items() if k in topic_lower),
        "Gift cards, wire transfers, crypto, pressure to act in minutes, and asking you to hide it from family.",
    )
    your_move = next(
        (v for k, v in _TOPIC_YOUR_MOVES.items() if k in topic_lower),
        "Stop. Screenshot. Verify through an official channel you look up yourself. Tell someone you trust.",
    )
    return {
        "id": f"gen-{uuid.uuid4().hex[:10]}",
        "title": f"Spotting {topic.title()}",
        "age_band": age_band,
        "source": "template",
        "duration_min": 5,
        "sections": [
            {
                "heading": "What it looks like",
                "body": f"Scammers targeting {label} often use '{topic}' — urgent language, secret requests, or payments that can't be reversed.",
            },
            {
                "heading": "Red flags",
                "body": red_flags,
            },
            {
                "heading": "Your move",
                "body": your_move,
            },
        ],
        "key_takeaway": f"When '{topic}' shows up with urgency and secrecy, assume scam until verified.",
    }


def _template_game(age_band: str) -> Dict[str, Any]:
    pool = _TEMPLATE_SCENARIOS.get(age_band) or _TEMPLATE_SCENARIOS["all"]
    scenario, options, correct, explanation = random.choice(pool)
    return {
        "id": f"gen-{uuid.uuid4().hex[:10]}",
        "title": "Daily scenario challenge",
        "type": "scenario_quiz",
        "age_band": age_band,
        "icon": "🎯",
        "scenario": scenario,
        "options": options,
        "correct": correct,
        "explanation": explanation,
        "source": "template",
    }


def _template_quiz(age_band: str, topic: Optional[str], count: int) -> List[Dict[str, Any]]:
    topic = topic or random.choice(TOPICS.get(age_band, TOPICS["all"]))
    questions = []
    for i in range(count):
        game = _template_game(age_band)
        questions.append({
            "id": f"gen-q-{uuid.uuid4().hex[:8]}",
            "question": game["scenario"],
            "options": game["options"],
            "correct": game["correct"],
            "explanation": game["explanation"],
            "source": "template",
        })
    return questions


def _parse_json_content(raw: str) -> Optional[Any]:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.split("\n")
        text = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                return None
        start = text.find("[")
        end = text.rfind("]")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                return None
    return None


def generate_lesson(topic: str, age_band: str) -> Dict[str, Any]:
    label = _age_label(age_band)
    system = (
        "You are GuardianPost Academy, creating short fraud-awareness lessons for "
        f"{label}. Return ONLY valid JSON with keys: title, duration_min (number), "
        "sections (array of {{heading, body}}), key_takeaway. Use warm, age-appropriate "
        "language. No markdown. Keep sections concise."
    )
    user = f"Create a lesson about: {topic}. Age band: {age_band} ({label})."
    raw = llm.chat(system, user)
    if raw:
        data = _parse_json_content(raw)
        if isinstance(data, dict) and data.get("sections"):
            fallback = _template_lesson(topic, age_band)
            # Models often omit fields or shape sections loosely; backfill so the
            # response always satisfies LessonOut instead of 500-ing the request.
            data["id"] = f"gen-{uuid.uuid4().hex[:10]}"
            data["age_band"] = age_band
            data["source"] = "ai"
            data.setdefault("title", fallback["title"])
            data.setdefault("key_takeaway", fallback["key_takeaway"])
            if not isinstance(data.get("duration_min"), int):
                data["duration_min"] = fallback.get("duration_min", 5)
            data["sections"] = _normalize_sections(data.get("sections")) or fallback["sections"]
            return data
    return _template_lesson(topic, age_band)


def _normalize_sections(raw: Any) -> List[Dict[str, str]]:
    """Coerce loosely-shaped model output into [{heading, body}] items."""
    out: List[Dict[str, str]] = []
    if not isinstance(raw, list):
        return out
    for s in raw:
        if isinstance(s, dict):
            heading = str(s.get("heading") or s.get("title") or "").strip()
            body = str(s.get("body") or s.get("text") or s.get("content") or "").strip()
            if body:
                out.append({"heading": heading or "Tip", "body": body})
        elif isinstance(s, str) and s.strip():
            out.append({"heading": "Tip", "body": s.strip()})
    return out


def generate_game(age_band: str, game_type: str = "scenario_quiz") -> Dict[str, Any]:
    label = _age_label(age_band)
    topic = random.choice(TOPICS.get(age_band, TOPICS["all"]))
    if game_type == "red_flag_hunt":
        system = (
            "You are GuardianPost Academy. Return ONLY valid JSON for a red-flag hunt game: "
            "{{title, type: 'red_flag_hunt', prompt, content (one scam message string), "
            "flags (array of exact substrings from content), explanation}}. "
            f"Audience: {label}. Topic hint: {topic}."
        )
    else:
        system = (
            "You are GuardianPost Academy. Return ONLY valid JSON for a scenario quiz: "
            "{{title, type: 'scenario_quiz', scenario, options (3 strings), correct (0-based index), "
            f"explanation}}. Audience: {label}. Topic hint: {topic}."
        )
    user = f"Generate one fresh {game_type} game. Be creative; avoid repeating common examples verbatim."
    raw = llm.chat(system, user)
    if raw:
        data = _parse_json_content(raw)
        if isinstance(data, dict) and (data.get("scenario") or data.get("content")):
            data["id"] = f"gen-{uuid.uuid4().hex[:10]}"
            data["age_band"] = age_band
            data["icon"] = "✨"
            data["source"] = "ai"
            data.setdefault("type", game_type)
            return data
    return _template_game(age_band)


def generate_quiz(age_band: str, topic: Optional[str], count: int = 5) -> List[Dict[str, Any]]:
    label = _age_label(age_band)
    topic = topic or random.choice(TOPICS.get(age_band, TOPICS["all"]))
    system = (
        "You are GuardianPost Academy. Return ONLY a JSON array of quiz questions. "
        "Each item: {{question, options (4 strings), correct (0-based index), explanation}}. "
        f"Audience: {label}. Topic: {topic}. Generate exactly {count} questions."
    )
    user = f"Create {count} multiple-choice scam-awareness questions."
    raw = llm.chat(system, user)
    if raw:
        data = _parse_json_content(raw)
        if isinstance(data, list) and len(data) >= 1:
            out = []
            for q in data[:count]:
                if not isinstance(q, dict) or "question" not in q:
                    continue
                options = q.get("options", [])[:4]
                correct_idx = q.get("correct", 0)
                if not isinstance(correct_idx, int) or correct_idx < 0 or correct_idx >= len(options):
                    correct_idx = 0
                out.append({
                    "id": f"gen-q-{uuid.uuid4().hex[:8]}",
                    "question": q["question"],
                    "options": options,
                    "correct": correct_idx,
                    "explanation": q.get("explanation", ""),
                    "source": "ai",
                })
            if out:
                return out
    return _template_quiz(age_band, topic, count)
