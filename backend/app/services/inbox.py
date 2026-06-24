"""In-app notification inbox — family scans, training, drills."""
from __future__ import annotations

from typing import Any, Dict, List

from sqlmodel import Session, select

from app.models import Alert, Document, HouseholdEvent, ScamAssessment, Simulation, User
from app.services.household import is_owner

_TIER_LABEL = {"safe": "Looks safe", "caution": "Be careful", "scam": "Likely scam"}
_OWNER_EVENT_TYPES = {"quiz_completed", "game_played", "drill_response", "member_created", "member_removed", "password_reset"}
_MEMBER_EVENT_TYPES = {"document_checked", "quiz_completed"}


def _pretty_type(doc_type: str) -> str:
    return doc_type.replace("_", " ") if doc_type else "message"


def _actor_name(session: Session, actor_id: int, cache: Dict[int, str]) -> str:
    if actor_id not in cache:
        u = session.get(User, actor_id)
        cache[actor_id] = u.name if u else "Someone"
    return cache[actor_id]


def build_inbox(session: Session, user: User) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    owner = is_owner(user)
    name_cache: Dict[int, str] = {}

    alert_rows = session.exec(
        select(Alert)
        .where(Alert.recipient_id == user.id)
        .order_by(Alert.created_at.desc())
        .limit(20)
    ).all()

    for alert in alert_rows:
        doc = session.get(Document, alert.document_id)
        assessment = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == alert.document_id)
        ).first()
        tier = assessment.tier if assessment else "safe"
        score = assessment.score if assessment else 0
        uploader_id = doc.owner_id if doc else None
        uploader = _actor_name(session, uploader_id, name_cache) if uploader_id else "A family member"
        doc_type = _pretty_type(doc.doc_type if doc else "message")
        tier_label = _TIER_LABEL.get(tier, tier)

        if uploader_id == user.id:
            title = "Your scan is saved"
            body = f"{tier_label} — {doc_type} (score {score})"
            href = "/history"
        else:
            title = f"{uploader} scanned a {doc_type}"
            body = f"{tier_label} — score {score}. Tap to review."
            href = "/dashboard" if owner else "/history"

        items.append(
            {
                "id": f"alert-{alert.id}",
                "kind": "scan",
                "title": title,
                "body": body,
                "href": href,
                "tier": tier,
                "unread": alert.status == "new",
                "created_at": alert.created_at,
            }
        )

    if user.household_id:
        events = session.exec(
            select(HouseholdEvent)
            .where(HouseholdEvent.household_id == user.household_id)
            .order_by(HouseholdEvent.created_at.desc())
            .limit(25)
        ).all()

        for event in events:
            if owner:
                if event.event_type == "document_checked":
                    continue
                if event.event_type not in _OWNER_EVENT_TYPES:
                    continue
            else:
                if event.event_type not in _MEMBER_EVENT_TYPES:
                    continue
                if event.event_type == "document_checked":
                    continue  # self-scan covered by alert inbox item

            actor = _actor_name(session, event.actor_id, name_cache)
            payload = event.payload or {}

            if event.event_type == "quiz_completed":
                percent = payload.get("percent")
                title = f"{actor} finished Academy training"
                body = f"Quiz score {percent}%" if percent is not None else event.summary
                href = "/learn"
                kind = "training"
            elif event.event_type == "game_played":
                title = f"{actor} played a safety game"
                body = event.summary or "Academy activity"
                href = "/learn"
                kind = "training"
            elif event.event_type == "drill_response":
                passed = payload.get("passed")
                outcome = "passed" if passed else "needs practice on"
                title = f"{actor} {outcome} a phishing drill"
                body = event.summary
                href = "/simulate"
                kind = "drill"
            elif event.event_type == "member_created":
                title = "New family member added"
                body = event.summary
                href = "/account"
                kind = "household"
            elif event.event_type == "member_removed":
                title = "Family member removed"
                body = event.summary
                href = "/account"
                kind = "household"
            elif event.event_type == "password_reset":
                title = "Member password reset"
                body = event.summary
                href = "/account"
                kind = "household"
            elif event.event_type == "document_checked":
                tier = str(payload.get("tier", "safe"))
                tier_label = _TIER_LABEL.get(tier, tier)
                title = "Your scan is saved"
                body = f"{tier_label} — score {payload.get('score', '—')}"
                href = "/history"
                kind = "scan"
            else:
                continue

            items.append(
                {
                    "id": f"event-{event.id}",
                    "kind": kind,
                    "title": title,
                    "body": body,
                    "href": href,
                    "tier": payload.get("tier") if kind == "scan" else None,
                    "unread": False,
                    "created_at": event.created_at,
                }
            )

    if not owner:
        pending = session.exec(
            select(Simulation)
            .where(Simulation.senior_id == user.id, Simulation.response == "pending")
            .order_by(Simulation.created_at.desc())
        ).all()
        for sim in pending:
            sender = session.get(User, sim.family_id)
            sender_name = sender.name if sender else "Your household owner"
            items.append(
                {
                    "id": f"drill-pending-{sim.id}",
                    "kind": "drill",
                    "title": "Phishing drill waiting",
                    "body": f"{sender_name} sent a practice scam — respond in Security lab",
                    "href": "/check",
                    "tier": "caution",
                    "unread": True,
                    "created_at": sim.created_at,
                }
            )

    items.sort(key=lambda x: x["created_at"], reverse=True)
    return items[:30]


def mark_alerts_seen(session: Session, user: User) -> int:
    rows = session.exec(
        select(Alert).where(Alert.recipient_id == user.id, Alert.status == "new")
    ).all()
    for row in rows:
        row.status = "seen"
        session.add(row)
    if rows:
        session.commit()
    return len(rows)
