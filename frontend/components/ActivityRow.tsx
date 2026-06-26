"use client";

import React, { useEffect, useState } from "react";
import { Mail, Phone } from "lucide-react";
import { RiskBadge } from "@/components/RiskBadge";
import { ShareSheet } from "@/components/ShareSheet";
import type { DocumentItem } from "@/lib/api";

export function activityTitle(doc: DocumentItem): string {
  if (doc.doc_type && doc.doc_type !== "unknown") {
    return doc.doc_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (doc.sender) return doc.sender;
  const line = doc.redacted_text?.split("\n").map((s) => s.trim()).find(Boolean) ?? "";
  if (line.length > 52) return `${line.slice(0, 52)}…`;
  if (line) return line;
  return "Checked message";
}

export function messagePreview(text: string, max = 180): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max)}…`;
}

/** Rich, expandable check row — shared by the owner dashboard "Recent activity"
 *  feed and the Check history page so both look and behave identically. */
export function ActivityRow({
  doc,
  memberName,
  highlighted = false,
  onHighlightEnd,
}: {
  doc: DocumentItem;
  memberName?: string;
  highlighted?: boolean;
  onHighlightEnd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const tier = doc.assessment?.tier;
  const assessment = doc.assessment;
  const Icon = doc.doc_type.includes("email")
    ? Mail
    : doc.doc_type.includes("phone") || doc.doc_type.includes("sms")
      ? Phone
      : Mail;
  const time = doc.created_at
    ? new Date(doc.created_at).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
  const title = activityTitle(doc);
  const summary = assessment?.explanation ?? "No analysis summary available.";
  const signals = assessment?.signals?.slice(0, 4) ?? [];
  const accent =
    tier === "scam" ? "var(--rust)" : tier === "caution" ? "var(--amberWarm)" : tier === "safe" ? "var(--sage)" : "var(--muted)";

  useEffect(() => {
    if (highlighted) setOpen(true);
  }, [highlighted]);

  return (
    <article
      id={`activity-doc-${doc.id}`}
      className={`activity-row activity-row--${tier ?? "pending"}${open ? " is-open" : ""}${highlighted ? " is-highlighted" : ""}`}
      style={{ "--activity-accent": accent } as React.CSSProperties}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onClick={() => {
        setOpen((v) => {
          const next = !v;
          if (!next) onHighlightEnd?.();
          return next;
        });
      }}
      tabIndex={0}
      aria-expanded={open}
    >
      <div className="activity-row__main">
        <div className="activity-row__icon" aria-hidden>
          <Icon size={20} color="var(--trust)" />
        </div>
        <div className="activity-row__body">
          <div className="activity-row__top">
            <div className="activity-row__titles">
              <strong className="activity-row__title">{title}</strong>
              <p className="activity-row__meta">
                {memberName && <span>{memberName}</span>}
                {memberName && time && <span aria-hidden> · </span>}
                {time && <span>{time}</span>}
                {doc.sender && doc.doc_type !== "unknown" && (
                  <>
                    <span aria-hidden> · </span>
                    <span>{doc.sender}</span>
                  </>
                )}
              </p>
            </div>
            {tier ? (
              <RiskBadge tier={tier} size="sm" />
            ) : (
              <span style={{ display: "inline-flex", alignItems: "center", padding: "0.25rem 0.7rem", borderRadius: 999, background: "var(--muted, #ccc)", color: "#fff", fontSize: "0.875rem", fontWeight: 700, whiteSpace: "nowrap", minHeight: 36, opacity: 0.6 }}>Pending</span>
            )}
          </div>
          <p className="activity-row__preview">{summary}</p>
          <span className="activity-row__hint">{open ? "Hide details" : "Tap for details"}</span>
        </div>
        <ShareSheet
          documentId={doc.id}
          scanTitle={title}
          memberName={memberName}
          tier={tier ?? "safe"}
          label="Share"
          compact
        />
      </div>

      {open && (
      <div className="activity-row__detail">
        <div className="activity-row__detail-grid">
          <div>
            <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>Verdict</div>
            <p className="activity-row__detail-text">{summary}</p>
            {assessment && (
              <p className="activity-row__score">
                Risk score: <strong>{assessment.score}</strong>/100
              </p>
            )}
          </div>
          {(doc.amount || doc.due_date) && (
            <div>
              <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>Bill details</div>
              {doc.amount && <p className="activity-row__detail-text">Amount: {doc.amount}</p>}
              {doc.due_date && <p className="activity-row__detail-text">Due: {doc.due_date}</p>}
            </div>
          )}
        </div>

        {signals.length > 0 && (
          <div className="activity-row__signals">
            <div className="eyebrow" style={{ marginBottom: "0.4rem" }}>Signals flagged</div>
            <ul>
              {signals.map((s) => (
                <li key={s.id}>
                  <strong>{s.label}</strong>
                  <span> — {s.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {doc.redacted_text && (
          <div className="activity-row__snippet">
            <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>Message excerpt</div>
            <p>&ldquo;{messagePreview(doc.redacted_text)}&rdquo;</p>
          </div>
        )}

        {assessment?.action_steps && assessment.action_steps.length > 0 && (
          <div className="activity-row__actions">
            <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>Suggested next steps</div>
            <ol>
              {assessment.action_steps.slice(0, 3).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        )}

        <div className="activity-row__share-bar">
          <p>Loop in someone who wasn&apos;t there — send the verdict and what to do next.</p>
          <ShareSheet
            documentId={doc.id}
            scanTitle={title}
            memberName={memberName}
            tier={tier ?? "safe"}
            label="Share with family"
          />
        </div>
      </div>
      )}
    </article>
  );
}
