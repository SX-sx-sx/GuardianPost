"use client";

import { motion } from "framer-motion";
import type { Assessment, BillBreakdown, CheckResult, DocumentItem, Signal, Tier } from "@/lib/api";
import { fadeUp, staggerContainer } from "@/lib/motion";
import { ActionCards } from "./ActionCards";
import { BillBreakdownCard } from "./BillBreakdownCard";
import { PrivacyBadge } from "./PrivacyBadge";
import { RiskBadge } from "./RiskBadge";
import { ScamOMeter } from "./ScamOMeter";
import { ShareSheet } from "./ShareSheet";
import { VoiceReader } from "./VoiceReader";

export type VerdictViewProps = {
  tier: Tier;
  score: number;
  explanation: string;
  signals?: Signal[];
  action_steps?: string[];
  advice?: string[];
  bill_breakdown?: BillBreakdown | null;
  variant?: "card" | "hero";
  large?: boolean;
  docType?: string;
  sender?: string | null;
  createdAt?: string;
  amount?: string | null;
  dueDate?: string | null;
  messageText?: string;
  redactedPii?: string[];
  privacyNote?: string;
  similar?: { message: string }[];
  documentId?: number;
  scanTitle?: string;
  showShare?: boolean;
  showVoiceReader?: boolean;
  showPrivacyBadge?: boolean;
  explanationSource?: string;
  heroEyebrow?: string;
};

const TIER_ACCENT: Record<Tier, string> = {
  safe: "var(--sage)",
  caution: "var(--amberWarm)",
  scam: "var(--rust)",
};

function prettyType(t: string) {
  return t.replace(/_/g, " ");
}

function formatDate(iso?: string | null) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return null;
  }
}

function MessageQuote({ text, pii }: { text: string; pii?: string[] }) {
  const trimmed = text.split(/\n+/).filter((l) => l.trim()).join("\n") || text;
  return (
    <div className="message-quote" role="region" aria-label="Scanned message">
      <div className="message-quote__head">
        <span className="message-quote__icon" aria-hidden>✉️</span>
        <div>
          <div className="message-quote__title">What was scanned</div>
          <div className="message-quote__sub">
            {pii && pii.length > 0
              ? `Personal details (${pii.join(", ")}) removed before saving.`
              : "Private — never sent to third parties."}
          </div>
        </div>
      </div>
      <pre className="message-quote__body">{trimmed}</pre>
    </div>
  );
}

function Pill({ label, value }: { label: string; value: string }) {
  return (
    <div className="verdict-pill">
      <div className="verdict-pill__label">{label}</div>
      <div className="verdict-pill__value">{value}</div>
    </div>
  );
}

export function VerdictView({
  tier,
  score,
  explanation,
  signals = [],
  action_steps = [],
  advice = [],
  bill_breakdown,
  variant = "card",
  large = false,
  docType,
  sender,
  createdAt,
  amount,
  dueDate,
  messageText,
  redactedPii,
  privacyNote,
  similar,
  documentId,
  scanTitle,
  showShare = false,
  showVoiceReader = false,
  showPrivacyBadge = false,
  explanationSource,
  heroEyebrow = "Instant verdict",
}: VerdictViewProps) {
  const accent = TIER_ACCENT[tier];
  const dateLabel = formatDate(createdAt);
  const steps = action_steps.length > 0 ? action_steps : [];
  const isHero = variant === "hero";

  const hero = (
    <div className={isHero ? "card verdict-hero" : undefined}>
      {isHero ? (
        <>
          <div className="verdict-card__header" style={{ marginBottom: "0.75rem" }}>
            <span className="eyebrow">{heroEyebrow}</span>
            <RiskBadge tier={tier} size={large ? "lg" : "md"} />
          </div>
          <p className="verdict-card__summary" style={{ fontSize: large ? "1.3rem" : "1.15rem", margin: "0 0 1rem" }}>
            {explanation}
          </p>
          <div className="verdict-hero__top">
            <ScamOMeter score={score} tier={tier} large={large} />
            {showVoiceReader && (
              <div className="verdict-hero__copy">
                <VoiceReader text={explanation} />
              </div>
            )}
          </div>
          {privacyNote && <p className="verdict-hero__note">{privacyNote}</p>}
        </>
      ) : (
        <>
          <div className="verdict-card__header">
            <div className="verdict-card__meta">
              {docType && (
                <span className="verdict-card__type">
                  {prettyType(docType)}
                  {sender ? ` · ${sender}` : ""}
                </span>
              )}
              {dateLabel && <span className="verdict-card__date">{dateLabel}</span>}
            </div>
            <RiskBadge tier={tier} size={large ? "lg" : "md"} />
          </div>
          <div className="verdict-card__summary-row">
            {large && <ScamOMeter score={score} tier={tier} large />}
            <p className="verdict-card__summary" style={{ fontSize: large ? "1.3rem" : "1.1rem" }}>
              {explanation}
            </p>
          </div>
          {(amount || dueDate) && (
            <div className="verdict-pill-row">
              {amount && <Pill label="Amount" value={amount} />}
              {dueDate && <Pill label="Date to note" value={dueDate} />}
            </div>
          )}
        </>
      )}
    </div>
  );

  const body = (
    <>
      {messageText?.trim() && <MessageQuote text={messageText} pii={redactedPii} />}

      {signals.length > 0 && (
        <div className={isHero ? "card" : undefined} style={isHero ? { padding: "1.25rem" } : { marginTop: isHero ? undefined : "1.25rem" }}>
          <div className="eyebrow" style={{ marginBottom: "0.65rem" }}>Why we think so</div>
          <motion.ul
            variants={isHero ? undefined : staggerContainer}
            initial={false}
            animate="show"
            className="verdict-signals"
          >
            {signals.map((s) => (
              <motion.li key={s.id} variants={isHero ? undefined : fadeUp}>
                <span aria-hidden className="verdict-signals__dot" style={{ color: accent }}>•</span>
                <span>
                  <strong>{s.label}.</strong> {s.reason}
                </span>
              </motion.li>
            ))}
          </motion.ul>
        </div>
      )}

      {steps.length > 0 && (
        <div style={{ marginTop: "1.25rem" }}>
          <div className="eyebrow" style={{ marginBottom: "0.65rem" }}>What to do now</div>
          <ActionCards steps={steps} />
        </div>
      )}

      {advice.length > 0 && !steps.length && (
        <div className="verdict-advice">
          <div className="eyebrow" style={{ marginBottom: "0.5rem" }}>What to do now</div>
          <ul>
            {advice.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      )}

      {bill_breakdown && (
        <div style={{ marginTop: "1rem" }}>
          <BillBreakdownCard bill={bill_breakdown} />
        </div>
      )}
      {!bill_breakdown && docType === "bill" && (
        <p style={{ marginTop: "1rem", color: "var(--text-muted)", fontSize: "0.9rem" }}>
          Detailed bill breakdown is not available for this scan. Check the signals above for specific concerns.
        </p>
      )}

      {showPrivacyBadge && <PrivacyBadge explanationSource={explanationSource} />}

      {similar && similar.length > 0 && (
        <div className="verdict-similar">
          <div className="eyebrow">Similar past checks</div>
          <ul>
            {similar.map((s, i) => (
              <li key={i}>{s.message}</li>
            ))}
          </ul>
        </div>
      )}

      {showShare && documentId && (
        <ShareSheet
          documentId={documentId}
          scanTitle={scanTitle ?? (docType ? prettyType(docType) : "Scan result")}
          tier={tier}
          label="Share with family"
        />
      )}
    </>
  );

  if (isHero) {
    return (
      <div className="verdict-view verdict-view--hero" style={{ display: "grid", gap: "1rem" }}>
        {hero}
        {body}
      </div>
    );
  }

  return (
    <motion.article
      variants={fadeUp}
      initial={false}
      animate="show"
      className="card verdict-card verdict-view verdict-view--card"
      style={{ padding: large ? "1.75rem" : "1.35rem", overflow: "hidden" }}
    >
      {hero}
      {body}
    </motion.article>
  );
}

export function verdictFromDocument(doc: DocumentItem, opts?: Partial<VerdictViewProps>): VerdictViewProps | null {
  const a = doc.assessment;
  if (!a) return null;
  return {
    tier: a.tier,
    score: a.score,
    explanation: a.explanation,
    signals: a.signals,
    action_steps: a.action_steps,
    advice: a.advice,
    bill_breakdown: a.bill_breakdown,
    docType: doc.doc_type,
    sender: doc.sender,
    createdAt: doc.created_at,
    amount: doc.amount,
    dueDate: doc.due_date,
    messageText: doc.redacted_text,
    redactedPii: doc.redacted_pii,
    similar: doc.similar,
    documentId: doc.id,
    scanTitle: prettyType(doc.doc_type),
    showShare: true,
    explanationSource: a.explanation_source,
    variant: "card",
    ...opts,
  };
}

export function verdictFromResult(
  result: CheckResult | Assessment,
  opts?: Partial<VerdictViewProps>
): VerdictViewProps {
  return {
    tier: result.tier,
    score: result.score,
    explanation: result.explanation,
    signals: result.signals,
    action_steps: result.action_steps,
    advice: result.advice,
    bill_breakdown: "bill_breakdown" in result ? result.bill_breakdown : null,
    privacyNote: "privacy_note" in result ? result.privacy_note : undefined,
    explanationSource: "explanation_source" in result ? result.explanation_source : undefined,
    variant: "hero",
    showVoiceReader: true,
    showPrivacyBadge: true,
    ...opts,
  };
}

/** @deprecated Use VerdictView with verdictFromDocument */
export function VerdictCard({ doc, large = false, showShare = true }: { doc: DocumentItem; large?: boolean; showShare?: boolean }) {
  const props = verdictFromDocument(doc, { large, showShare, variant: "card" });
  if (!props) return null;
  return <VerdictView {...props} />;
}

/** @deprecated Use VerdictView with verdictFromResult */
export function CheckResultView({
  result,
  privacyNote,
  similar,
  large,
  messageText,
  redactedPii,
}: {
  result: CheckResult | Assessment;
  privacyNote?: string;
  similar?: { message: string }[];
  large?: boolean;
  messageText?: string;
  redactedPii?: string[];
}) {
  return (
    <VerdictView
      {...verdictFromResult(result, {
        large,
        similar,
        messageText,
        redactedPii,
        privacyNote,
        variant: "hero",
        showVoiceReader: true,
        showPrivacyBadge: true,
      })}
    />
  );
}
