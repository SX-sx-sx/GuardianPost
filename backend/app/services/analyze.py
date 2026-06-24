"""Run analysis pipeline without persisting — guest checks and previews."""
from __future__ import annotations

from typing import Dict, Optional

from app.config import get_settings
from app.services import bill_explainer, classifier, llm, redaction, scam_engine
from app.services.action_steps import build_action_steps


def analyze_text(raw_text: str) -> Dict:
    settings = get_settings()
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

    tier = analysis["tier"]
    bill = bill_explainer.explain_bill(raw_text, fields, tier)
    action_steps = build_action_steps(analysis, fields)

    return {
        "score": analysis["score"],
        "tier": tier,
        "signals": analysis["signals"],
        "explanation": explanation,
        "advice": analysis["advice"],
        "explanation_source": source,
        "doc_type": fields["doc_type"],
        "sender": fields["sender"],
        "amount": fields["amount"],
        "due_date": fields["due_date"],
        "redacted_preview": redacted_text[:500],
        "pii_redacted_count": len(pii),
        "action_steps": action_steps,
        "bill_breakdown": bill,
        "privacy_note": "Personal details are removed before any AI processing. Your text is not saved.",
    }
