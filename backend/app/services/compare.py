"""Find similar past documents by overlapping scam signals."""
from __future__ import annotations

from typing import Dict, List, Optional

from sqlmodel import Session, select

from app.models import Document, ScamAssessment


def find_similar(
    session: Session,
    owner_id: int,
    current_doc_id: int,
    current_signals: List[dict],
    limit: int = 3,
) -> List[Dict]:
    current_ids = {s.get("id") for s in current_signals if s.get("id")}
    if not current_ids:
        return []

    docs = session.exec(
        select(Document)
        .where(Document.owner_id == owner_id, Document.id != current_doc_id)
        .order_by(Document.created_at.desc())
        .limit(20)
    ).all()

    matches: List[Dict] = []
    for doc in docs:
        assessment = session.exec(
            select(ScamAssessment).where(ScamAssessment.document_id == doc.id)
        ).first()
        if not assessment:
            continue
        other_ids = {s.get("id") for s in assessment.signals if s.get("id")}
        overlap = current_ids & other_ids
        if not overlap:
            continue
        matches.append({
            "document_id": doc.id,
            "doc_type": doc.doc_type,
            "sender": doc.sender,
            "tier": assessment.tier,
            "score": assessment.score,
            "created_at": doc.created_at.isoformat(),
            "shared_signals": list(overlap),
            "message": f"Similar to a {assessment.tier} check from {doc.created_at.strftime('%b %d')}",
        })
        if len(matches) >= limit:
            break
    return matches
