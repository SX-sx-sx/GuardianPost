"""Alert actions and family notifications."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app import auth
from app.auth import check_rate_limit
from app.db import get_session
from app.models import Alert, Document, NotificationLog, ScamAssessment, User
from app.schemas import InboxActionRequest, InboxItemOut, NotificationOut, ShareSummaryOut
from app.services.inbox import build_inbox, clear_inbox, mark_alerts_seen, set_item_state

router = APIRouter(prefix="/alerts", tags=["alerts"])

_VALID_STATUS = {"new", "seen", "resolved"}


@router.patch("/{alert_id}")
def update_alert(
    alert_id: int,
    status: str,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> dict:
    if status not in _VALID_STATUS:
        raise HTTPException(status_code=400, detail="Invalid status")
    alert = session.get(Alert, alert_id)
    if not alert or alert.recipient_id != user.id:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = status
    session.add(alert)
    session.commit()
    return {"ok": True, "status": status}


@router.post("/{alert_id}/remind")
def send_reminder(
    alert_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> NotificationOut:
    # Rate-limit: max 1 reminder per alert per 5-minute window per user.
    check_rate_limit(f"remind:{user.id}:{alert_id}")
    alert = session.get(Alert, alert_id)
    if not alert or alert.recipient_id != user.id:
        raise HTTPException(status_code=404, detail="Alert not found")
    doc = session.get(Document, alert.document_id)
    assessment = session.exec(
        select(ScamAssessment).where(ScamAssessment.document_id == alert.document_id)
    ).first()
    tier = assessment.tier if assessment else "unknown"
    body = f"Reminder from GuardianPost: please review the {tier} message we flagged. I'm here to help."
    note = NotificationLog(
        recipient_id=user.id,
        channel="sms",
        subject="GuardianPost reminder sent",
        body=body,
        document_id=alert.document_id,
        alert_id=alert.id,
    )
    session.add(note)
    session.commit()
    session.refresh(note)
    return NotificationOut(
        id=note.id,
        channel=note.channel,
        subject=note.subject,
        body=note.body,
        document_id=note.document_id,
        created_at=note.created_at,
    )


@router.get("/inbox", response_model=List[InboxItemOut])
def inbox(
    view: str = "active",
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[InboxItemOut]:
    rows = build_inbox(session, user, view=view)
    return [InboxItemOut(**row) for row in rows]


@router.post("/inbox/mark-seen")
def inbox_mark_seen(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> dict:
    count = mark_alerts_seen(session, user)
    return {"ok": True, "marked": count}


@router.post("/inbox/archive")
def inbox_archive(
    body: InboxActionRequest,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> dict:
    set_item_state(session, user, body.item_id, archived=body.archived)
    return {"ok": True}


@router.post("/inbox/clear")
def inbox_clear(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
    _: None = Depends(auth.csrf_protect),
) -> dict:
    count = clear_inbox(session, user)
    return {"ok": True, "cleared": count}


@router.get("/notifications", response_model=List[NotificationOut])
def list_notifications(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[NotificationOut]:
    rows = session.exec(
        select(NotificationLog)
        .where(NotificationLog.recipient_id == user.id)
        .order_by(NotificationLog.created_at.desc())
        .limit(50)
    ).all()
    return [
        NotificationOut(
            id=n.id,
            channel=n.channel,
            subject=n.subject,
            body=n.body,
            document_id=n.document_id,
            created_at=n.created_at,
        )
        for n in rows
    ]


@router.get("/share/{document_id}", response_model=ShareSummaryOut)
def share_summary(
    document_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> ShareSummaryOut:
    from app.routes.documents import _visible_owner_ids

    doc = session.get(Document, document_id)
    if not doc or doc.owner_id not in _visible_owner_ids(session, user):
        raise HTTPException(status_code=404, detail="Document not found")
    assessment = session.exec(
        select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
    ).first()
    if not assessment:
        raise HTTPException(status_code=404, detail="No assessment")
    tier_label = {"safe": "Looks safe", "caution": "Be careful", "scam": "Likely scam"}.get(
        assessment.tier, assessment.tier
    )
    subject = f"GuardianPost summary: {tier_label}"
    body = (
        f"Hi — I checked a {doc.doc_type.replace('_', ' ')} with GuardianPost.\n\n"
        f"Verdict: {tier_label} (score {assessment.score})\n"
        f"{assessment.explanation}\n\n"
        f"Next steps:\n"
        + "\n".join(f"{i+1}. {s}" for i, s in enumerate(assessment.action_steps[:4]))
    )
    _expl = assessment.explanation
    if len(_expl) > 115:
        # Hard-cap so SMS stays under 160 chars regardless of word boundaries.
        _expl = _expl[:112] + "…"
    sms = f"GuardianPost: {tier_label} — {_expl}"
    return ShareSummaryOut(subject=subject, body=body, sms_body=sms)
