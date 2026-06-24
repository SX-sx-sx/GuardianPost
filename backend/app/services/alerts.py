"""Family alert fan-out.

By default GuardianPost only writes in-app alerts (a row per linked family member).
Email/Telegram are optional and stubbed behind env flags so the core works with
zero external services.
"""
from __future__ import annotations

import logging
from typing import List

from sqlmodel import Session

from app.config import get_settings
from app.models import Alert, Document, Household, NotificationLog, ScamAssessment, User

logger = logging.getLogger("guardianpost.alerts")

_TIER_SEVERITY = {"safe": "info", "caution": "warning", "scam": "critical"}


def create_alerts_for_document(
    session: Session, document: Document, assessment: ScamAssessment
) -> List[Alert]:
    """Create one alert per family member linked to the document's owner."""
    settings = get_settings()
    severity = _TIER_SEVERITY.get(assessment.tier, "info")

    # Household owner receives alerts for member activity
    owner_recipients: List[int] = []
    doc_owner = session.get(User, document.owner_id)
    if doc_owner and doc_owner.household_id and doc_owner.role == "member":
        hh = session.get(Household, doc_owner.household_id)
        if hh:
            owner_recipients.append(hh.owner_id)

    recipient_ids = set(owner_recipients)
    # Scanner gets a confirmation notification in their inbox
    if document.uploaded_by_id:
        recipient_ids.add(document.uploaded_by_id)

    created: List[Alert] = []
    for rid in recipient_ids:
        alert = Alert(
            document_id=document.id,
            recipient_id=rid,
            severity=severity,
            status="new",
        )
        session.add(alert)
        created.append(alert)

    if created:
        session.commit()
        from app.services.household import emit_event

        senior = doc_owner
        senior_name = senior.name if senior else "A family member"
        if senior and senior.household_id:
            emit_event(
                session,
                household_id=senior.household_id,
                actor_id=senior.id,
                event_type="document_checked",
                summary=f"{senior_name} checked a {assessment.tier} message (score {assessment.score})",
                payload={
                    "document_id": document.id,
                    "tier": assessment.tier,
                    "score": assessment.score,
                    "doc_type": document.doc_type,
                },
            )
        for alert in created:
            session.refresh(alert)
            family = session.get(User, alert.recipient_id)
            if not family:
                continue
            msg = (
                f"GuardianPost alert: {senior_name} checked a {assessment.tier} "
                f"message. Open your dashboard to review."
            )
            session.add(
                NotificationLog(
                    recipient_id=family.id,
                    channel="sms",
                    subject="GuardianPost family alert",
                    body=msg,
                    document_id=document.id,
                    alert_id=alert.id,
                )
            )
            session.add(
                NotificationLog(
                    recipient_id=family.id,
                    channel="email",
                    subject=f"GuardianPost: {assessment.tier} check for {senior_name}",
                    body=msg,
                    document_id=document.id,
                    alert_id=alert.id,
                )
            )
        session.commit()

    if settings.alert_email_enabled or settings.alert_telegram_enabled:
        # Hook point for real channels; intentionally a no-op stub in v1.
        logger.info(
            "Would dispatch %d external alert(s) at severity=%s (channels stubbed).",
            len(created),
            severity,
        )

    return created
