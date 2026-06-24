"""Household membership, events, and aggregated metrics."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Set

from fastapi import HTTPException
from sqlmodel import Session, select

from app.auth import hash_pin, invalidate_user_sessions, lookup_user_by_email
from app.models import (
    Alert,
    Document,
    Household,
    HouseholdEvent,
    ScamAssessment,
    Simulation,
    User,
)

MAX_MEMBERS = 5


def normalize_role(role: str) -> str:
    if role in ("family", "owner"):
        return "owner"
    if role in ("senior", "member"):
        return "member"
    return role


def is_owner(user: User) -> bool:
    return normalize_role(user.role) == "owner"


def get_household(session: Session, user: User) -> Optional[Household]:
    if not user.household_id:
        return None
    return session.get(Household, user.household_id)


def household_member_ids(session: Session, user: User) -> Set[int]:
    """IDs whose documents/data the user may view."""
    ids: Set[int] = {user.id}
    hh = get_household(session, user)
    if not hh:
        return ids
    if is_owner(user):
        members = session.exec(
            select(User).where(
                User.household_id == hh.id,
                User.is_active == True,
            )
        ).all()
        ids.update(m.id for m in members if m.id)
    return ids


def list_members(session: Session, owner: User) -> List[User]:
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    hh = get_household(session, owner)
    if not hh:
        return []
    return list(
        session.exec(
            select(User).where(
                User.household_id == hh.id,
                User.role.in_(["member", "senior"]),  # type: ignore[attr-defined]
                User.is_active == True,
            )
        ).all()
    )


def count_members(session: Session, household_id: int) -> int:
    return len(
        session.exec(
            select(User).where(
                User.household_id == household_id,
                User.role.in_(["member", "senior"]),  # type: ignore[attr-defined]
                User.is_active == True,
            )
        ).all()
    )


def create_member(
    session: Session,
    owner: User,
    *,
    name: str,
    email: str,
    password: str,
    age_band: str = "adults",
) -> User:
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    hh = get_household(session, owner)
    if not hh:
        raise HTTPException(status_code=400, detail="No household")
    if count_members(session, hh.id) >= MAX_MEMBERS:
        raise HTTPException(status_code=400, detail=f"Maximum {MAX_MEMBERS} family members")

    email_norm = email.strip().lower()
    if lookup_user_by_email(session, email_norm):
        raise HTTPException(status_code=409, detail="Email already registered")

    member = User(
        name=name.strip(),
        email=email_norm,
        role="member",
        pin_hash=hash_pin(password),
        household_id=hh.id,
        age_band=age_band,
    )
    session.add(member)
    session.commit()
    session.refresh(member)
    emit_event(
        session,
        household_id=hh.id,
        actor_id=owner.id,
        event_type="member_created",
        summary=f"Added family member {member.name}",
        payload={"member_id": member.id, "email": member.email},
    )
    return member


def delete_member(session: Session, owner: User, member_id: int) -> None:
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    member = session.get(User, member_id)
    if not member or member.household_id != owner.household_id or member.role != "member":
        raise HTTPException(status_code=404, detail="Member not found")
    member.is_active = False
    member.email = f"_deleted_{member.id}_{member.email}"
    session.add(member)
    # Resolve any open alerts for this member's documents
    member_doc_ids = [
        d.id for d in session.exec(
            select(Document).where(Document.owner_id == member_id)
        ).all()
    ]
    if member_doc_ids:
        open_alerts = session.exec(
            select(Alert).where(
                Alert.document_id.in_(member_doc_ids),
                Alert.status == "new",
            )
        ).all()
        for alert in open_alerts:
            alert.status = "resolved"
            session.add(alert)
    # Cancel pending drills for this member
    pending_sims = session.exec(
        select(Simulation).where(Simulation.senior_id == member_id, Simulation.response == "pending")
    ).all()
    for sim in pending_sims:
        sim.response = "cancelled"
        session.add(sim)
    session.commit()
    invalidate_user_sessions(member_id)
    emit_event(
        session,
        household_id=owner.household_id,
        actor_id=owner.id,
        event_type="member_removed",
        summary=f"Removed family member {member.name}",
        payload={"member_id": member.id},
    )


def reset_member_password(session: Session, owner: User, member_id: int, new_password: str) -> None:
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    member = session.get(User, member_id)
    if not member or member.household_id != owner.household_id or member.role != "member":
        raise HTTPException(status_code=404, detail="Member not found")
    member.pin_hash = hash_pin(new_password)
    session.add(member)
    session.commit()
    invalidate_user_sessions(member_id)
    emit_event(
        session,
        household_id=owner.household_id,
        actor_id=owner.id,
        event_type="password_reset",
        summary=f"Reset password for {member.name}",
        payload={"member_id": member.id},
    )


def emit_event(
    session: Session,
    *,
    household_id: int,
    actor_id: int,
    event_type: str,
    summary: str,
    payload: Optional[Dict[str, Any]] = None,
) -> HouseholdEvent:
    ev = HouseholdEvent(
        household_id=household_id,
        actor_id=actor_id,
        event_type=event_type,
        summary=summary,
        payload=payload or {},
    )
    session.add(ev)
    session.commit()
    session.refresh(ev)
    return ev


def member_metrics(session: Session, member: User) -> Dict[str, Any]:
    docs = session.exec(
        select(Document).where(Document.owner_id == member.id)
    ).all()
    tiers = {"safe": 0, "caution": 0, "scam": 0}
    scores: List[int] = []
    for doc in docs:
        a = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        if a:
            tiers[a.tier] = tiers.get(a.tier, 0) + 1
            scores.append(a.score)

    quiz_events = session.exec(
        select(HouseholdEvent).where(
            HouseholdEvent.actor_id == member.id,
            HouseholdEvent.event_type == "quiz_completed",
        )
    ).all()
    quiz_percents = [e.payload.get("percent", 0) for e in quiz_events if e.payload]

    game_count = len(
        session.exec(
            select(HouseholdEvent).where(
                HouseholdEvent.actor_id == member.id,
                HouseholdEvent.event_type == "game_played",
            )
        ).all()
    )

    last_doc = max((d.created_at for d in docs), default=None)
    return {
        "member_id": member.id,
        "name": member.name,
        "email": member.email,
        "age_band": member.age_band,
        "checks_total": len(docs),
        "tiers": tiers,
        "avg_score": round(sum(scores) / len(scores)) if scores else 0,
        "quiz_count": len(quiz_events),
        "avg_quiz_percent": round(sum(quiz_percents) / len(quiz_percents)) if quiz_percents else None,
        "games_played": game_count,
        "last_active": (last_doc or member.created_at).isoformat(),
    }


def household_overview(session: Session, owner: User) -> Dict[str, Any]:
    if not is_owner(owner):
        raise HTTPException(status_code=403, detail="Owner access required")
    hh = get_household(session, owner)
    if not hh:
        raise HTTPException(status_code=404, detail="Household not found")

    members = list_members(session, owner)
    member_stats = [member_metrics(session, m) for m in members]
    owner_stats = member_metrics(session, owner)

    agg_tiers = {"safe": 0, "caution": 0, "scam": 0}
    total_checks = 0
    for ms in member_stats + [owner_stats]:
        total_checks += ms["checks_total"]
        for k, v in ms["tiers"].items():
            agg_tiers[k] = agg_tiers.get(k, 0) + v

    events = session.exec(
        select(HouseholdEvent)
        .where(HouseholdEvent.household_id == hh.id)
        .order_by(HouseholdEvent.created_at.desc())
        .limit(30)
    ).all()

    return {
        "household_id": hh.id,
        "household_name": hh.name,
        "owner": {"id": owner.id, "name": owner.name, "email": owner.email},
        "members": member_stats,
        "owner_stats": owner_stats,
        "aggregated": {
            "checks_total": total_checks,
            "tiers": agg_tiers,
            "member_count": len(members),
            "slots_remaining": MAX_MEMBERS - len(members),
        },
        "recent_events": [
            {
                "id": e.id,
                "event_type": e.event_type,
                "summary": e.summary,
                "actor_id": e.actor_id,
                "payload": e.payload,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ],
    }
