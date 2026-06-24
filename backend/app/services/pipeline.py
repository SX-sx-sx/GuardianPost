"""End-to-end document processing, shared by the API and the seed script.

Flow: detect scam signals + fields on the in-memory raw text, then redact for
storage, then build an explanation (LLM if enabled, else deterministic
template), persist, and fan out family alerts. Raw text is never persisted.
"""
from __future__ import annotations

from typing import Optional, Tuple

from sqlmodel import Session

from fastapi import HTTPException

from app.config import get_settings
from app.models import Document, ScamAssessment
from app.services import alerts, bill_explainer, classifier, llm, redaction, scam_engine
from app.services.action_steps import build_action_steps


def process_text(
    session: Session,
    owner_id: int,
    uploaded_by_id: int,
    raw_text: str,
    image_path: Optional[str] = None,
) -> Tuple[Document, ScamAssessment]:
    settings = get_settings()

    if not raw_text or not raw_text.strip():
        raise HTTPException(
            status_code=400,
            detail="Could not extract text from the image — try pasting the text instead.",
        )

    analysis = scam_engine.analyze(raw_text)
    fields = classifier.classify(raw_text)

    if settings.redact_pii:
        redacted_text, pii = redaction.redact(raw_text)
    else:
        redacted_text, pii = raw_text, []

    llm_text = llm.explain(redacted_text, analysis, fields)
    if llm_text:
        explanation = llm_text
        source = "llm"
    else:
        explanation = scam_engine.template_explanation(redacted_text, analysis, fields)
        source = "template"

    try:
        document = Document(
            owner_id=owner_id,
            uploaded_by_id=uploaded_by_id,
            image_path=image_path,
            redacted_text=redacted_text,
            redacted_pii=pii,
            doc_type=fields["doc_type"],
            sender=fields["sender"],
            amount=fields["amount"],
            due_date=fields["due_date"],
        )
        session.add(document)
        session.flush()  # assign document.id

        assessment = ScamAssessment(
            document_id=document.id,
            score=analysis["score"],
            tier=analysis["tier"],
            signals=analysis["signals"],
            explanation=explanation,
            advice=analysis["advice"],
            action_steps=build_action_steps(analysis, fields),
            bill_breakdown=bill_explainer.explain_bill(raw_text, fields, analysis["tier"]),
            explanation_source=source,
        )
        session.add(assessment)
        session.flush()  # assign assessment.id

        alerts.create_alerts_for_document(session, document, assessment)
        session.commit()
        session.refresh(document)
        session.refresh(assessment)
        return document, assessment
    except Exception:
        session.rollback()
        raise
