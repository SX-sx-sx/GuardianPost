"""Household calendar — document due dates + manual entries."""
from __future__ import annotations

import re
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Set

from fastapi import HTTPException
from sqlmodel import Session, select

from app.models import CalendarEntry, Document, Household, ScamAssessment, User
from app.routes.documents import _visible_owner_ids
from app.services.household import get_household, is_owner, list_members

_MEMBER_COLORS = ["#5a8f7b", "#4a6fa5", "#b8860b", "#8b6b9e", "#c45a3c"]
_OWNER_COLOR = "#c45a3c"
_BILL_COLOR = "#4a6fa5"


def _parse_date(s: str) -> Optional[date]:
    if not s:
        return None
    s = s.strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m-%d-%Y", "%d/%m/%Y",
                "%B %d, %Y", "%b %d, %Y", "%B %d %Y", "%b %d %Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    # Month-and-day with no year (e.g. "April 22") — assume the current year.
    for fmt in ("%B %d", "%b %d"):
        try:
            md = datetime.strptime(s, fmt)
            return date(date.today().year, md.month, md.day)
        except ValueError:
            continue
    m = re.match(r"^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$", s)
    if m:
        y = int(m.group(3))
        if y < 100:
            y += 2000
        return date(y, int(m.group(1)), int(m.group(2)))
    try:
        return datetime.fromisoformat(s.replace("Z", "")).date()
    except ValueError:
        return None


def _iso(d: date) -> str:
    return d.isoformat()


def _user_color(user_id: int, owner_id: int, member_ids: List[int]) -> str:
    if user_id == owner_id:
        return _OWNER_COLOR
    try:
        idx = member_ids.index(user_id)
        return _MEMBER_COLORS[idx % len(_MEMBER_COLORS)]
    except ValueError:
        return _MEMBER_COLORS[0]


def _can_view_entry(user: User, entry: CalendarEntry, owner: bool) -> bool:
    # Shared household calendar: every member (and the owner) sees every event
    # in their household, regardless of who created it.
    return user.household_id == entry.household_id


def household_people(session: Session, user: User) -> List[Dict[str, Any]]:
    hh = get_household(session, user)
    if not hh:
        return [{"id": user.id, "name": user.name, "role": user.role, "color": _OWNER_COLOR}]
    owner = session.get(User, hh.owner_id)
    # Shared calendar: every household member can see everyone, so resolve the
    # full member roster regardless of who is viewing.
    members = list_members(session, owner) if owner else [user]
    member_ids = [m.id for m in members]
    people: List[Dict[str, Any]] = []
    if owner:
        people.append(
            {
                "id": owner.id,
                "name": owner.name,
                "role": "owner",
                "color": _user_color(owner.id, hh.owner_id, member_ids),
            }
        )
    for m in members:
        people.append(
            {
                "id": m.id,
                "name": m.name,
                "role": "member",
                "color": _user_color(m.id, hh.owner_id, member_ids),
            }
        )
    return people


def build_feed(session: Session, user: User) -> List[Dict[str, Any]]:
    owner = is_owner(user)
    hh = get_household(session, user)
    people = household_people(session, user)
    name_by_id = {p["id"]: p["name"] for p in people}
    owner_id = hh.owner_id if hh else user.id
    member_ids = [p["id"] for p in people if p["role"] == "member"]
    items: List[Dict[str, Any]] = []

    visible_ids = _visible_owner_ids(session, user)
    if not owner:
        visible_ids = {user.id}

    docs = session.exec(
        select(Document).where(
            Document.owner_id.in_(visible_ids),
            Document.due_date.isnot(None),
        )
    ).all()

    for doc in docs:
        if not doc.due_date:
            continue
        parsed = _parse_date(doc.due_date)
        if not parsed:
            continue
        assessment = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        tier = assessment.tier if assessment else "safe"
        title = doc.doc_type.replace("_", " ").title()
        if doc.sender:
            title = f"{title} — {doc.sender}"
        assignee = doc.owner_id
        items.append(
            {
                "id": f"doc-{doc.id}",
                "title": title,
                "description": f"Due date from a scanned {doc.doc_type.replace('_', ' ')}",
                "event_date": _iso(parsed),
                "start_time": None,
                "end_time": None,
                "all_day": True,
                "source": "document",
                "kind": "bill",
                "visibility": "household",
                "tier": tier,
                "amount": doc.amount,
                "color": _BILL_COLOR,
                "assignee_id": assignee,
                "assignee_name": name_by_id.get(assignee, "Household"),
                "created_by_id": doc.uploaded_by_id,
                "created_by_name": name_by_id.get(doc.uploaded_by_id, "Household"),
                "document_id": doc.id,
                "entry_id": None,
                "message": (doc.redacted_text or "")[:600],
            }
        )

    if hh:
        entries = session.exec(
            select(CalendarEntry).where(CalendarEntry.household_id == hh.id)
        ).all()
        for entry in entries:
            if not _can_view_entry(user, entry, owner):
                continue
            parsed = _parse_date(entry.event_date)
            if not parsed:
                continue
            assignee = entry.created_by_id
            items.append(
                {
                    "id": f"entry-{entry.id}",
                    "title": entry.title,
                    "description": entry.description,
                    "event_date": _iso(parsed),
                    "start_time": entry.start_time,
                    "end_time": entry.end_time,
                    "all_day": entry.all_day,
                    "source": "custom",
                    "kind": entry.event_kind,
                    "visibility": entry.visibility,
                    "tier": None,
                    "amount": None,
                    "color": entry.color or _user_color(assignee, owner_id, member_ids),
                    "assignee_id": assignee,
                    "assignee_name": name_by_id.get(assignee, "Household"),
                    "created_by_id": entry.created_by_id,
                    "created_by_name": name_by_id.get(entry.created_by_id, "Household"),
                    "document_id": None,
                    "entry_id": entry.id,
                }
            )

    items.sort(key=lambda x: (x["event_date"], x.get("start_time") or "00:00"))
    return items


def create_entry(
    session: Session,
    user: User,
    *,
    title: str,
    event_date: str,
    description: str = "",
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    all_day: bool = True,
    visibility: str = "private",
    color: Optional[str] = None,
) -> CalendarEntry:
    hh = get_household(session, user)
    if not hh:
        raise HTTPException(status_code=400, detail="Join a household to use the calendar")
    if visibility not in ("private", "household"):
        raise HTTPException(status_code=400, detail="Invalid visibility")
    if is_owner(user) and visibility == "household":
        pass  # owner broadcast
    elif not is_owner(user) and visibility not in ("private", "household"):
        raise HTTPException(status_code=400, detail="Invalid visibility")

    parsed = _parse_date(event_date)
    if not parsed:
        raise HTTPException(status_code=400, detail="Invalid event_date")

    owner_user = session.get(User, hh.owner_id)
    member_ids: List[int] = []
    if owner_user:
        member_ids = [
            m.id
            for m in session.exec(
                select(User).where(User.household_id == hh.id, User.role == "member")
            ).all()
        ]
    entry = CalendarEntry(
        household_id=hh.id,
        created_by_id=user.id,
        title=title.strip(),
        description=description.strip(),
        event_date=_iso(parsed),
        start_time=start_time,
        end_time=end_time,
        all_day=all_day,
        visibility=visibility,
        color=color or _user_color(user.id, hh.owner_id, member_ids),
    )
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry


def update_entry(
    session: Session,
    user: User,
    entry_id: int,
    **fields: Any,
) -> CalendarEntry:
    entry = session.get(CalendarEntry, entry_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Event not found")
    owner = is_owner(user)
    if entry.created_by_id != user.id and not owner:
        raise HTTPException(status_code=403, detail="Not allowed")
    if entry.household_id != user.household_id:
        raise HTTPException(status_code=403, detail="Not allowed")

    if "title" in fields and fields["title"]:
        entry.title = fields["title"].strip()
    if "description" in fields:
        entry.description = (fields["description"] or "").strip()
    if "event_date" in fields and fields["event_date"]:
        parsed = _parse_date(fields["event_date"])
        if not parsed:
            raise HTTPException(status_code=400, detail="Invalid event_date")
        entry.event_date = _iso(parsed)
    if "start_time" in fields:
        entry.start_time = fields["start_time"]
    if "end_time" in fields:
        entry.end_time = fields["end_time"]
    if "all_day" in fields:
        entry.all_day = bool(fields["all_day"])
    if "visibility" in fields and fields["visibility"] in ("private", "household"):
        entry.visibility = fields["visibility"]
    if "color" in fields and fields["color"]:
        entry.color = fields["color"]
    entry.updated_at = datetime.now(timezone.utc)
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry


def delete_entry(session: Session, user: User, entry_id: int) -> None:
    entry = session.get(CalendarEntry, entry_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Event not found")
    if entry.created_by_id != user.id and not is_owner(user):
        raise HTTPException(status_code=403, detail="Not allowed")
    if entry.household_id != user.household_id:
        raise HTTPException(status_code=403, detail="Not allowed")
    session.delete(entry)
    session.commit()
