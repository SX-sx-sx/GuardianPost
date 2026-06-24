"""Household calendar API — bills from scans + manual events."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app import auth
from app.db import get_session
from app.models import Document, ScamAssessment, User
from app.routes.documents import _visible_owner_ids
from app.schemas import (
    CalendarEventOut,
    CalendarFeedItemOut,
    CalendarPersonOut,
    CreateCalendarEntryRequest,
    UpdateCalendarEntryRequest,
)
from app.services import calendar_service

router = APIRouter(prefix="/calendar", tags=["calendar"])


@router.get("/feed", response_model=List[CalendarFeedItemOut])
def calendar_feed(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[CalendarFeedItemOut]:
    rows = calendar_service.build_feed(session, user)
    return [CalendarFeedItemOut(**row) for row in rows]


@router.get("/people", response_model=List[CalendarPersonOut])
def calendar_people(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[CalendarPersonOut]:
    rows = calendar_service.household_people(session, user)
    return [CalendarPersonOut(**row) for row in rows]


@router.post("/entries", response_model=CalendarFeedItemOut, dependencies=[Depends(auth.csrf_protect)])
def create_entry(
    body: CreateCalendarEntryRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> CalendarFeedItemOut:
    entry = calendar_service.create_entry(
        session,
        user,
        title=body.title,
        event_date=body.event_date,
        description=body.description,
        start_time=body.start_time,
        end_time=body.end_time,
        all_day=body.all_day,
        visibility=body.visibility,
        color=body.color,
    )
    rows = calendar_service.build_feed(session, user)
    match = next((r for r in rows if r.get("entry_id") == entry.id), None)
    if match:
        return CalendarFeedItemOut(**match)
    return CalendarFeedItemOut(
        id=f"entry-{entry.id}",
        title=entry.title,
        description=entry.description,
        event_date=entry.event_date,
        start_time=entry.start_time,
        end_time=entry.end_time,
        all_day=entry.all_day,
        source="custom",
        kind=entry.event_kind,
        visibility=entry.visibility,
        color=entry.color,
        assignee_id=entry.created_by_id,
        assignee_name=user.name,
        created_by_id=entry.created_by_id,
        created_by_name=user.name,
        entry_id=entry.id,
    )


@router.patch("/entries/{entry_id}", response_model=CalendarFeedItemOut, dependencies=[Depends(auth.csrf_protect)])
def update_entry(
    entry_id: int,
    body: UpdateCalendarEntryRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> CalendarFeedItemOut:
    calendar_service.update_entry(
        session,
        user,
        entry_id,
        **body.model_dump(exclude_unset=True),
    )
    rows = calendar_service.build_feed(session, user)
    match = next((r for r in rows if r.get("entry_id") == entry_id), None)
    if not match:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Event not found")
    return CalendarFeedItemOut(**match)


@router.delete("/entries/{entry_id}", dependencies=[Depends(auth.csrf_protect)])
def delete_entry(
    entry_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    calendar_service.delete_entry(session, user, entry_id)
    return {"ok": True}


@router.get("", response_model=List[CalendarEventOut])
def calendar_events(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[CalendarEventOut]:
    """Legacy endpoint — document due dates only."""
    owner_ids = _visible_owner_ids(session, user)
    docs = session.exec(
        select(Document)
        .where(Document.owner_id.in_(owner_ids), Document.due_date.isnot(None))
        .order_by(Document.due_date)
    ).all()
    events: List[CalendarEventOut] = []
    for doc in docs:
        if not doc.due_date:
            continue
        assessment = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        tier = assessment.tier if assessment else "safe"
        title = doc.doc_type.replace("_", " ").title()
        if doc.sender:
            title = f"{title} — {doc.sender}"
        events.append(
            CalendarEventOut(
                document_id=doc.id,
                title=title,
                due_date=doc.due_date,
                amount=doc.amount,
                tier=tier,
                doc_type=doc.doc_type,
            )
        )
    return events
