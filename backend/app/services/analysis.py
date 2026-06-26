"""Risk analysis: collected metrics + AI/template inference per account."""
from __future__ import annotations

import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlmodel import Session, select

from app.db import engine
from app.models import Document, Household, HouseholdEvent, ScamAssessment, Simulation, User
from app.services import llm
from app.services.household import get_household, is_owner, list_members, member_metrics

_RISK_LEVELS = (
    (75, "high"),
    (50, "elevated"),
    (25, "moderate"),
    (0, "low"),
)


def _risk_level(score: int) -> str:
    for threshold, label in _RISK_LEVELS:
        if score >= threshold:
            return label
    return "low"


def _collect_signal_stats(session: Session, user_id: int) -> List[Dict[str, Any]]:
    docs = session.exec(select(Document).where(Document.owner_id == user_id)).all()
    counter: Counter = Counter()
    labels: Dict[str, str] = {}
    for doc in docs:
        a = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        if not a:
            continue
        for s in a.signals:
            sid = s.get("id", "unknown")
            counter[sid] += 1
            labels[sid] = s.get("label", sid)
    return [
        {"id": sid, "label": labels[sid], "count": count}
        for sid, count in counter.most_common(8)
    ]


def _issues_faced(session: Session, user_id: int) -> List[Dict[str, Any]]:
    docs = session.exec(
        select(Document).where(Document.owner_id == user_id).order_by(Document.created_at.desc())
    ).all()
    by_type: Dict[str, Dict] = {}
    for doc in docs:
        a = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        if not a or a.tier == "safe":
            continue
        key = doc.doc_type.replace("_", " ")
        if key not in by_type:
            by_type[key] = {"category": key, "count": 0, "max_score": 0, "tiers": Counter()}
        by_type[key]["count"] += 1
        by_type[key]["max_score"] = max(by_type[key]["max_score"], a.score)
        by_type[key]["tiers"][a.tier] += 1
    out = []
    for v in sorted(by_type.values(), key=lambda x: -x["count"]):
        out.append({
            "category": v["category"],
            "count": v["count"],
            "max_score": v["max_score"],
            "tier_mix": dict(v["tiers"]),
        })
    return out


def _drill_stats(session: Session, user_id: int) -> Dict[str, Any]:
    rows = session.exec(
        select(Simulation).where(Simulation.senior_id == user_id)
    ).all()
    passed = sum(1 for r in rows if r.response == "passed")
    failed = sum(1 for r in rows if r.response == "failed")
    total = passed + failed
    return {
        "drills_total": len(rows),
        "drills_passed": passed,
        "drills_failed": failed,
        "drill_pass_rate": round(100 * passed / total) if total else None,
    }


def _risk_trend(session: Session, user_id: int) -> str:
    docs = session.exec(
        select(Document).where(Document.owner_id == user_id).order_by(Document.created_at.desc()).limit(10)
    ).all()
    if len(docs) < 3:
        return "stable"
    scores = []
    for doc in reversed(docs):
        a = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        if a:
            scores.append(a.score)
    if len(scores) < 3:
        return "stable"
    mid = len(scores) // 2
    early = sum(scores[:mid]) / mid
    late = sum(scores[mid:]) / (len(scores) - mid)
    if late < early - 8:
        return "improving"
    if late > early + 8:
        return "worsening"
    return "stable"


def _composite_risk_score(metrics: Dict, drill: Dict, signals: List[Dict]) -> int:
    avg = metrics.get("avg_score", 0) or 0
    tiers = metrics.get("tiers", {})
    total = max(metrics.get("checks_total", 0), 1)
    scam_ratio = tiers.get("scam", 0) / total
    caution_ratio = tiers.get("caution", 0) / total
    quiz = metrics.get("avg_quiz_percent")
    quiz_penalty = max(0, 70 - quiz) * 0.15 if quiz is not None else 0
    drill_penalty = 0
    if drill.get("drill_pass_rate") is not None and drill["drill_pass_rate"] < 70:
        drill_penalty = (70 - drill["drill_pass_rate"]) * 0.2
    signal_boost = min(15, sum(s["count"] for s in signals[:3]) * 3)
    raw = (
        avg * 0.45
        + scam_ratio * 100 * 0.35
        + caution_ratio * 100 * 0.12
        + signal_boost
        + quiz_penalty
        + drill_penalty
    )
    return min(100, max(0, round(raw)))


def _template_inference(
    user: User,
    metrics: Dict,
    signals: List[Dict],
    issues: List[Dict],
    drill: Dict,
    composite: int,
) -> Dict[str, Any]:
    level = _risk_level(composite)
    patterns = [s["label"] for s in signals[:4]] or ["No repeat scam signals yet"]
    issue_lines = [f"{i['category']} ({i['count']}×)" for i in issues[:4]] or ["None flagged yet"]

    vulns = []
    if metrics.get("avg_quiz_percent") is not None and metrics["avg_quiz_percent"] < 70:
        vulns.append("Quiz scores suggest more scam-education practice would help.")
    if drill.get("drill_pass_rate") is not None and drill["drill_pass_rate"] < 80:
        vulns.append("Phishing drills show room to pause before acting on urgent messages.")
    if metrics.get("tiers", {}).get("scam", 0) >= 2:
        vulns.append("Multiple likely-scam checks — extra caution advised for new messages.")
    if not vulns:
        vulns.append("No major vulnerability flags from current activity.")

    recs = [
        "Verify bills and messages through official apps — never gift-card payments.",
        "Discuss suspicious items with your household owner before paying.",
    ]
    if user.age_band in ("kids", "teens"):
        recs.insert(0, "Tell a trusted adult before clicking links or sharing codes.")
    if user.age_band == "seniors":
        recs.insert(0, "Call back on a known number — not the one in the message.")

    trend = metrics.get("risk_trend", "stable")
    outlook = {
        "improving": "Recent checks look safer than before — keep using GuardianPost.",
        "worsening": "Recent exposure is trending up — review Academy lessons this week.",
        "stable": "Activity is steady — maintain healthy verification habits.",
    }.get(trend, "Activity is steady.")

    return {
        "source": "template",
        "composite_risk_score": composite,
        "risk_level": level,
        "summary": (
            f"{user.name}'s overall exposure is {level} (score {composite}/100). "
            f"Issues seen: {', '.join(issue_lines)}. "
            f"Common signals: {', '.join(patterns[:3])}."
        ),
        "scam_patterns": patterns,
        "issues_summary": issue_lines,
        "vulnerabilities": vulns,
        "recommendations": recs[:4],
        "outlook": outlook,
    }


def _ai_inference(
    user: User,
    metrics: Dict,
    signals: List[Dict],
    issues: List[Dict],
    drill: Dict,
    composite: int,
) -> Optional[Dict[str, Any]]:
    system = (
        "You are GuardianPost risk analyst. Return ONLY valid JSON with keys: "
        "summary (2-3 sentences), scam_patterns (array of strings), "
        "vulnerabilities (array), recommendations (array), outlook (1 sentence). "
        "Be specific to the data. Age-appropriate tone."
    )
    user_msg = json.dumps({
        "name": user.name,
        "age_band": user.age_band,
        "composite_risk_score": composite,
        "metrics": metrics,
        "top_signals": signals,
        "issues_faced": issues,
        "drill_stats": drill,
    })
    try:
        raw = llm.chat(system, user_msg)
    except Exception:
        # network/timeout/model error → let caller use the template inference
        return None
    if not raw:
        return None
    text = raw.strip()
    if text.startswith("```"):
        lines = text.split("\n")
        text = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start < 0:
            return None
        try:
            data = json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            return None
    return {
        "source": "ai",
        "composite_risk_score": composite,
        "risk_level": _risk_level(composite),
        "summary": str(data.get("summary", "")),
        "scam_patterns": _as_str_list(data.get("scam_patterns"))[:6],
        "issues_summary": [i["category"] for i in issues[:5]],
        "vulnerabilities": _as_str_list(data.get("vulnerabilities"))[:5],
        "recommendations": _as_str_list(data.get("recommendations"))[:5],
        "outlook": str(data.get("outlook", "")),
    }


def _as_str_list(value: Any) -> List[str]:
    """Models sometimes return objects where we expect plain strings; flatten
    them so InferenceOut (List[str]) validation never fails."""
    if not isinstance(value, list):
        return []
    out: List[str] = []
    for item in value:
        if isinstance(item, str):
            text = item.strip()
        elif isinstance(item, dict):
            # prefer a human-readable field, else compact the dict
            text = str(
                item.get("text")
                or item.get("description")
                or item.get("category")
                or item.get("name")
                or ", ".join(f"{k}: {v}" for k, v in item.items())
            ).strip()
        else:
            text = str(item).strip()
        if text:
            out.append(text)
    return out


def build_user_analysis(session: Session, user: User, use_ai: bool = True) -> Dict[str, Any]:
    base = member_metrics(session, user)
    drill = _drill_stats(session, user.id)
    signals = _collect_signal_stats(session, user.id)
    issues = _issues_faced(session, user.id)
    trend = _risk_trend(session, user.id)

    docs = session.exec(
        select(Document).where(Document.owner_id == user.id).order_by(Document.created_at.desc()).limit(8)
    ).all()
    recent = []
    for doc in docs:
        a = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        recent.append({
            "document_id": doc.id,
            "doc_type": doc.doc_type,
            "tier": a.tier if a else "safe",
            "score": a.score if a else 0,
            "created_at": doc.created_at.isoformat(),
        })

    upcoming = sum(1 for d in docs if d.due_date)

    metrics = {
        **base,
        **drill,
        "risk_trend": trend,
        "max_risk_score": max((r["score"] for r in recent), default=0),
        "due_dates_tracked": upcoming,
    }
    composite = _composite_risk_score(base, drill, signals)
    # use_ai=False (household overview) skips the slow per-member LLM call and
    # uses deterministic inference; full AI detail is on /analysis/user/{id}.
    inference = _ai_inference(user, metrics, signals, issues, drill, composite) if use_ai else None
    if not inference:
        inference = _template_inference(user, metrics, signals, issues, drill, composite)

    return {
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "age_band": user.age_band,
        "metrics": metrics,
        "top_signals": signals,
        "issues_faced": issues,
        "recent_checks": recent,
        "inference": inference,
    }


def analysis_for_user(session: Session, viewer: User, target_id: Optional[int] = None) -> Dict[str, Any]:
    if target_id is None or target_id == viewer.id:
        return build_user_analysis(session, viewer)

    target = session.get(User, target_id)
    # Return 403 for both "not found" and "wrong household" to prevent user enumeration.
    # Also reject owner-to-owner lookups — owners may only view member/senior accounts.
    if (
        not target
        or not is_owner(viewer)
        or target.household_id != viewer.household_id
        or target.role not in ("member", "senior")
    ):
        raise HTTPException(status_code=403, detail="Access denied")
    return build_user_analysis(session, target)


def household_analysis(session: Session, owner: User) -> Dict[str, Any]:
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    hh = get_household(session, owner)
    if not hh:
        raise HTTPException(status_code=404, detail="Household not found")

    # Each profile runs an independent LLM inference (~20-30s). Run them
    # concurrently with a private session per worker (SQLite is opened with
    # check_same_thread=False) so household wall-time is one call, not N.
    members = [owner] + list_members(session, owner)

    def _analyze(u: User) -> Dict[str, Any]:
        with Session(engine) as s:
            return build_user_analysis(s, u, use_ai=False)

    with ThreadPoolExecutor(max_workers=min(6, len(members))) as ex:
        profiles = list(ex.map(_analyze, members))

    agg_composite = round(
        sum(p["inference"]["composite_risk_score"] for p in profiles) / len(profiles)
    )
    all_issues: Counter = Counter()
    for p in profiles:
        for issue in p["issues_faced"]:
            all_issues[issue["category"]] += issue["count"]

    household_inference = {
        "source": profiles[0]["inference"]["source"],
        "composite_risk_score": agg_composite,
        "risk_level": _risk_level(agg_composite),
        "summary": (
            f"Household '{hh.name}' — {len(profiles)} accounts tracked. "
            f"Combined exposure is {_risk_level(agg_composite)} ({agg_composite}/100). "
            f"Top issue areas: {', '.join(c for c, _ in all_issues.most_common(3)) or 'none yet'}."
        ),
        "member_highlights": [
            {
                "name": p["name"],
                "risk_level": p["inference"]["risk_level"],
                "composite_risk_score": p["inference"]["composite_risk_score"],
            }
            for p in profiles
        ],
        "recommendations": [
            "Review the highest-risk member's recent checks together this week.",
            "Run a household phishing drill from the Drills tab.",
            "Complete Academy quizzes for each age band in the family.",
        ],
    }

    try:
        raw = llm.chat(
            "You are GuardianPost. Return JSON: summary, recommendations (array), outlook.",
            json.dumps({"household": hh.name, "profiles": [
                {"name": p["name"], "risk": p["inference"]["composite_risk_score"], "issues": p["issues_faced"][:3]}
                for p in profiles
            ]}),
        )
    except Exception:
        raw = None
    if raw:
        try:
            text = raw.strip()
            if text.startswith("```"):
                lines = text.split("\n")
                text = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])
            data = json.loads(text[text.find("{") : text.rfind("}") + 1])
            household_inference["source"] = "ai"
            household_inference["summary"] = str(data.get("summary", household_inference["summary"]))
            recs = _as_str_list(data.get("recommendations"))
            if recs:
                household_inference["recommendations"] = recs[:5]
            household_inference["outlook"] = str(data.get("outlook", ""))
        except (json.JSONDecodeError, ValueError):
            household_inference["outlook"] = "Keep monitoring member activity on the Analysis tab."

    return {
        "household_id": hh.id,
        "household_name": hh.name,
        "profiles": profiles,
        "household_inference": household_inference,
    }


# ── Cached entry points (used by the routes) ─────────────────────────────────
# These wrap the heavy builders above with the TTL cache so the Analysis page
# is instant after the first build, and a manual refresh can force a rebuild.

def cached_user_analysis(session: Session, viewer: User, target_id: Optional[int] = None,
                         *, force: bool = False) -> Dict[str, Any]:
    from app.services import analysis_cache
    # Authorization is enforced here, before any cache read.
    if target_id is None or target_id == viewer.id:
        subject_id = viewer.id
    else:
        target = session.get(User, target_id)
        if (
            not target
            or not is_owner(viewer)
            or target.household_id != viewer.household_id
            or target.role not in ("member", "senior")
        ):
            raise HTTPException(status_code=403, detail="Access denied")
        subject_id = target_id

    subject = f"user:{subject_id}"

    def builder(s: Session) -> Dict[str, Any]:
        u = s.get(User, subject_id)
        return build_user_analysis(s, u)

    if force:
        return analysis_cache.rebuild_now(session, subject, builder)
    return analysis_cache.get_or_build(session, subject, builder)


def cached_household_analysis(session: Session, owner: User, *, force: bool = False) -> Dict[str, Any]:
    from app.services import analysis_cache
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    hh = get_household(session, owner)
    if not hh:
        raise HTTPException(status_code=404, detail="Household not found")

    subject = f"household:{hh.id}"
    owner_id = owner.id

    def builder(s: Session) -> Dict[str, Any]:
        o = s.get(User, owner_id)
        return household_analysis(s, o)

    if force:
        return analysis_cache.rebuild_now(session, subject, builder)
    return analysis_cache.get_or_build(session, subject, builder)
