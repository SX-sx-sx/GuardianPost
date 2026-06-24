"""Family endpoints: link to a senior, and the combined feed of letters + alerts."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app import auth
from app.db import get_session
from app.models import Alert, Document, ScamAssessment, User
from app.schemas import AlertOut, DocumentOut, FamilyFeedOut
from app.routes.documents import _serialize, _visible_owner_ids

router = APIRouter(prefix="/family", tags=["family"])



@router.get("/feed", response_model=FamilyFeedOut)
def family_feed(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> FamilyFeedOut:
    owner_ids = _visible_owner_ids(session, user)

    docs = session.exec(
        select(Document)
        .where(Document.owner_id.in_(owner_ids))
        .order_by(Document.created_at.desc())
        .limit(50)
    ).all()
    documents: List[DocumentOut] = [_serialize(session, d) for d in docs]

    alert_rows = session.exec(
        select(Alert).where(Alert.recipient_id == user.id).order_by(Alert.created_at.desc())
    ).all()

    alerts_out: List[AlertOut] = []
    if alert_rows:
        alert_doc_ids = list({a.document_id for a in alert_rows})
        visible_ids = _visible_owner_ids(session, user)
        docs_map = {d.id: d for d in session.exec(
            select(Document).where(
                Document.id.in_(alert_doc_ids),
                Document.owner_id.in_(visible_ids),
            )
        ).all()}
        assessments_map = {a.document_id: a for a in session.exec(select(ScamAssessment).where(ScamAssessment.document_id.in_(alert_doc_ids))).all()}
        for a in alert_rows:
            doc = docs_map.get(a.document_id)
            assessment = assessments_map.get(a.document_id)
            alerts_out.append(
                AlertOut(
                    id=a.id,
                    document_id=a.document_id,
                    severity=a.severity,
                    status=a.status,
                    created_at=a.created_at,
                    doc_type=doc.doc_type if doc else "unknown",
                    sender=doc.sender if doc else None,
                    tier=assessment.tier if assessment else "caution",
                    score=assessment.score if assessment else 0,
                )
            )

    return FamilyFeedOut(documents=documents, alerts=alerts_out)
