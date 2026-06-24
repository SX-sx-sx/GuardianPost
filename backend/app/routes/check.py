"""Guest and authenticated instant checks."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlmodel import Session

from app import auth
from app.auth import check_rate_limit
from app.config import get_settings
from app.db import get_session
from app.models import User
from app.schemas import BillBreakdownOut, CheckResultOut, GuestCheckRequest, SignalOut
from app.services import ocr
from app.services.analyze import analyze_text
from app.services.pipeline import process_text

router = APIRouter(prefix="/check", tags=["check"])


def _to_result(data: dict, saved: bool = False) -> CheckResultOut:
    bill = data.get("bill_breakdown")
    bill_out = None
    if bill:
        bill_out = BillBreakdownOut(**bill)
    return CheckResultOut(
        score=data["score"],
        tier=data["tier"],
        signals=[SignalOut(**s) for s in data["signals"]],
        explanation=data["explanation"],
        advice=data["advice"],
        action_steps=data["action_steps"],
        doc_type=data["doc_type"],
        sender=data.get("sender"),
        amount=data.get("amount"),
        due_date=data.get("due_date"),
        bill_breakdown=bill_out,
        privacy_note=data["privacy_note"],
        explanation_source=data["explanation_source"],
        saved=saved,
    )


@router.post("/guest", response_model=CheckResultOut)
def guest_check(request: Request, body: GuestCheckRequest) -> CheckResultOut:
    check_rate_limit(f"guest:{request.client.host}")
    text = body.text.strip()
    if len(text) < 10:
        raise HTTPException(status_code=400, detail="Please paste at least a few words to check.")
    if len(text) > 10_000:
        raise HTTPException(status_code=400, detail="Text too long. Please paste up to 10,000 characters.")
    return _to_result(analyze_text(text), saved=False)


@router.post("/instant", response_model=CheckResultOut, dependencies=[Depends(auth.csrf_protect)])
async def instant_check(
    text: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    save: bool = Form(default=False),
    user: User = Depends(auth.get_current_user),
    session: Session = Depends(get_session),
) -> CheckResultOut:
    check_rate_limit(f"instant:{user.id}")
    settings = get_settings()
    raw = (text or "").strip()
    if file is not None:
        data = await file.read()
        if data:
            if len(data) > 25 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="File too large. Please upload images under 25 MB.")
            if settings.enable_ocr:
                raw = raw or ocr.extract_text(data, file.filename)
    if not raw:
        raise HTTPException(status_code=400, detail="Provide text or an image to check.")

    if save:
        document, assessment = process_text(
            session, owner_id=user.id, uploaded_by_id=user.id, raw_text=raw
        )
        return _to_result(
            {
                "score": assessment.score,
                "tier": assessment.tier,
                "signals": assessment.signals,
                "explanation": assessment.explanation,
                "advice": assessment.advice,
                "action_steps": assessment.action_steps,
                "doc_type": document.doc_type,
                "sender": document.sender,
                "amount": document.amount,
                "due_date": document.due_date,
                "bill_breakdown": assessment.bill_breakdown,
                "privacy_note": "Saved to your history · PII redacted · Rules-based verdict",
                "explanation_source": assessment.explanation_source,
            },
            saved=True,
        )
    return _to_result(analyze_text(raw), saved=False)
