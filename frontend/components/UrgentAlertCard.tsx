"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { AlertItem, DocumentItem, Tier } from "@/lib/api";
import { RiskBadge } from "./RiskBadge";
import { ShareSheet } from "./ShareSheet";

function formatDocType(docType: string): string {
  return docType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function alertHeadline(tier: Tier, docType: string): string {
  const label = formatDocType(docType);
  return tier === "scam" ? `Likely scam: ${label}` : `Needs a second look: ${label}`;
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  if (diff < 0) return "just now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function UrgentAlertCard({
  alert,
  doc,
  memberName,
  queueCount,
  onReview,
  onHandled,
  onShareOpen,
}: {
  alert: AlertItem;
  doc: DocumentItem;
  memberName?: string;
  queueCount: number;
  onReview: () => void;
  onHandled: () => void;
  onShareOpen?: () => void;
}) {
  const tier = alert.tier;
  const assessment = doc.assessment;
  const nextStep = assessment?.action_steps?.[0] ?? assessment?.explanation ?? "Review before anyone replies or pays.";
  const scanTitle = formatDocType(doc.doc_type);
  const who = memberName ?? "A family member";

  return (
    <div className="urgent-alert-card">
      <div className="urgent-alert-card__top">
        <div>
          <div className="eyebrow">Needs your attention</div>
          <h2 className="urgent-alert-card__title">{alertHeadline(tier, alert.doc_type)}</h2>
        </div>
        <RiskBadge tier={tier} size="sm" />
      </div>

      <p className="urgent-alert-card__meta">
        {who} checked this {relativeTime(alert.created_at)}
        {alert.sender ? ` · from ${alert.sender}` : ""}
        {assessment ? ` · risk ${assessment.score}/100` : ""}
      </p>

      <p className="urgent-alert-card__step">
        <AlertTriangle size={16} aria-hidden />
        <span>{nextStep}</span>
      </p>

      {queueCount > 1 && (
        <p className="urgent-alert-card__queue">
          {queueCount - 1} more high-risk check{queueCount - 1 === 1 ? "" : "s"} waiting — handle this one first.
        </p>
      )}

      <div className="urgent-alert-card__actions">
        <button type="button" className="btn urgent-alert-card__btn-primary" onClick={onReview}>
          Review details
        </button>
        <ShareSheet
          documentId={doc.id}
          scanTitle={scanTitle}
          memberName={memberName}
          tier={tier}
          label="Share with family"
          triggerClassName="urgent-alert-card__btn-share"
          onOpen={onShareOpen}
        />
        <button type="button" className="btn urgent-alert-card__btn-muted" onClick={onHandled}>
          <CheckCircle2 size={16} aria-hidden />
          Mark handled
        </button>
      </div>
    </div>
  );
}
