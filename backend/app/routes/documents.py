"""Document endpoints: upload (runs the full pipeline), get, list, re-explain."""
from __future__ import annotations

import uuid
from pathlib import Path
from typing import List, Optional, Set

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlmodel import Session, select

from app import auth
from app.auth import check_rate_limit
from app.config import get_settings
from app.db import get_session
from app.models import Document, ScamAssessment, User, AuditLog
from app.services.household import household_member_ids
from app.schemas import AskQuestionRequest, AssessmentOut, BillBreakdownOut, DocumentOut, SignalOut, SimilarDocOut
from app.services.compare import find_similar
from app.services import llm, ocr
from app.services.pipeline import process_text

router = APIRouter(prefix="/documents", tags=["documents"])


def _visible_owner_ids(session: Session, user: User) -> Set[int]:
    return household_member_ids(session, user)


def _serialize(session: Session, document: Document) -> DocumentOut:
    assessment = session.exec(
        select(ScamAssessment).where(ScamAssessment.document_id == document.id)
    ).first()
    assessment_out = None
    if assessment:
        bill = None
        if assessment.bill_breakdown:
            bill = BillBreakdownOut(**assessment.bill_breakdown)
        assessment_out = AssessmentOut(
            score=assessment.score,
            tier=assessment.tier,
            signals=[SignalOut(**s) for s in assessment.signals],
            explanation=assessment.explanation,
            advice=assessment.advice or [],
            action_steps=assessment.action_steps or [],
            bill_breakdown=bill,
            explanation_source=assessment.explanation_source,
        )
    similar = []
    if assessment:
        similar = [
            SimilarDocOut(**s)
            for s in find_similar(
                session, document.owner_id, document.id, assessment.signals
            )
        ]
    return DocumentOut(
        id=document.id,
        owner_id=document.owner_id,
        uploaded_by_id=document.uploaded_by_id,
        doc_type=document.doc_type,
        sender=document.sender,
        amount=document.amount,
        due_date=document.due_date,
        redacted_text=document.redacted_text,
        redacted_pii=document.redacted_pii,
        created_at=document.created_at,
        assessment=assessment_out,
        similar=similar,
    )


@router.post("", response_model=DocumentOut, dependencies=[Depends(auth.csrf_protect)])
async def upload_document(
    text: Optional[str] = Form(default=None),
    owner_name: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> DocumentOut:
    check_rate_limit(f"upload:{user.id}")
    settings = get_settings()

    owner = user
    if owner_name and owner_name != user.name:
        from app.services.household import is_owner as _is_owner
        if not _is_owner(user):
            raise HTTPException(status_code=403, detail="Only household owners can file on behalf of others")
        target = auth.lookup_user_by_name(session, owner_name)
        if not target or target.household_id != user.household_id:
            raise HTTPException(status_code=404, detail="Member not found in your household")
        owner = target

    image_path: Optional[str] = None
    raw_text = (text or "").strip()

    if file is not None:
        data = await file.read()
        if data:
            if len(data) > 25 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="File too large. Please upload images under 25 MB.")
            _allowed_content_types = {
                "image/jpeg", "image/png", "image/gif", "image/webp",
                "image/tiff", "application/pdf",
            }
            _allowed_extensions = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".tiff", ".tif", ".pdf"}
            # Validate both content-type AND extension to prevent content-type spoofing.
            if not file.content_type or file.content_type not in _allowed_content_types:
                raise HTTPException(status_code=415, detail="Unsupported file type. Please upload an image or PDF.")
            raw_ext = Path(file.filename or "").suffix.lower()
            if not raw_ext or raw_ext not in _allowed_extensions:
                raise HTTPException(status_code=415, detail="Unsupported file type. Please upload an image or PDF.")
            # Use a UUID-only filename — never trust user-supplied names in the path.
            dest = settings.resolved_upload_dir / f"{uuid.uuid4().hex}"
            dest.write_bytes(data)
            image_path = str(dest)
            try:
                if not raw_text and settings.enable_ocr:
                    raw_text = ocr.extract_text(data, file.filename)
            except Exception:
                dest.unlink(missing_ok=True)
                image_path = None
                raise

    if not raw_text:
        if image_path:
            Path(image_path).unlink(missing_ok=True)
        raise HTTPException(
            status_code=400,
            detail="No text found. Paste the letter's text, or upload a clearer image with OCR enabled.",
        )

    document, _ = process_text(
        session,
        owner_id=owner.id,
        uploaded_by_id=user.id,
        raw_text=raw_text,
        image_path=image_path,
    )

    session.add(AuditLog(actor_id=user.id, action="upload", target=f"document:{document.id}"))
    session.commit()

    return _serialize(session, document)


@router.get("", response_model=List[DocumentOut])
def list_documents(
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> List[DocumentOut]:
    owner_ids = _visible_owner_ids(session, user)
    docs = session.exec(
        select(Document).where(Document.owner_id.in_(owner_ids)).order_by(Document.created_at.desc())
    ).all()
    return [_serialize(session, d) for d in docs]


@router.get("/{document_id}", response_model=DocumentOut)
def get_document(
    document_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> DocumentOut:
    document = session.get(Document, document_id)
    if not document or document.owner_id not in _visible_owner_ids(session, user):
        raise HTTPException(status_code=404, detail="Document not found")
    return _serialize(session, document)


@router.post(
    "/{document_id}/explain",
    response_model=DocumentOut,
    dependencies=[Depends(auth.csrf_protect)],
)
def reexplain_document(
    document_id: int,
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> DocumentOut:
    document = session.get(Document, document_id)
    if not document or document.owner_id not in _visible_owner_ids(session, user):
        raise HTTPException(status_code=404, detail="Document not found")
    check_rate_limit(f"explain:{user.id}:{document_id}")
    assessment = session.exec(
        select(ScamAssessment).where(ScamAssessment.document_id == document.id)
    ).first()
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")
    if not document.redacted_text:
        raise HTTPException(status_code=422, detail="No stored text available for re-analysis.")

    fields = {
        "doc_type": document.doc_type,
        "sender": document.sender,
        "amount": document.amount,
        "due_date": document.due_date,
    }
    analysis = {"score": assessment.score, "tier": assessment.tier, "signals": assessment.signals}
    fresh = llm.explain(document.redacted_text, analysis, fields)
    if fresh:
        assessment.explanation = fresh
        assessment.explanation_source = "llm"
        session.add(assessment)
        session.commit()
        session.refresh(assessment)

    return _serialize(session, document)


@router.post(
    "/{document_id}/ask",
    dependencies=[Depends(auth.csrf_protect)],
)
def ask_about_document(
    document_id: int,
    body: "AskQuestionRequest",
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    check_rate_limit(f"ask:{user.id}")
    document = session.get(Document, document_id)
    if not document or document.owner_id not in _visible_owner_ids(session, user):
        raise HTTPException(status_code=404, detail="Document not found")
    if not document.redacted_text:
        raise HTTPException(status_code=422, detail="No stored text available.")
    assessment = session.exec(
        select(ScamAssessment).where(ScamAssessment.document_id == document.id)
    ).first()
    tier = assessment.tier if assessment else "unknown"
    system = (
        "You are GuardianPost, a calm safety assistant. A user is asking a follow-up question "
        "about a document they submitted for scam analysis. Answer in 2-3 plain sentences. "
        "Be warm and practical. Do not ask for personal information. No markdown."
    )
    context = (
        f"Document type: {document.doc_type}. Verdict: {tier}.\n"
        f"Document text (redacted):\n{document.redacted_text[:2000]}\n\n"
        f"User question: {body.question}"
    )
    answer = llm.chat(system, context)
    if not answer:
        answer = (
            "I can't process that follow-up right now. "
            "Please re-read the warning signs above, or call your bank or a trusted family member for advice."
        )
    return {"answer": answer}
