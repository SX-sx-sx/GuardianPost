"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Mail,
  MessageSquare,
  Share2,
  Smartphone,
  X,
} from "lucide-react";
import { shareSummary, type ShareSummary, type Tier } from "@/lib/api";
import { RiskBadge } from "./RiskBadge";

const TIER_HINT: Record<Tier, string> = {
  safe: "Looks legitimate — share so everyone is reassured.",
  caution: "Needs a second look — loop in family before paying or replying.",
  scam: "High risk — warn family not to respond or send money.",
};

type CopyKind = "full" | "sms";

function encodeMailto(summary: ShareSummary): string {
  return `mailto:?subject=${encodeURIComponent(summary.subject)}&body=${encodeURIComponent(summary.body)}`;
}

function encodeSms(summary: ShareSummary): string {
  return `sms:?body=${encodeURIComponent(summary.sms_body)}`;
}

function encodeWhatsApp(summary: ShareSummary): string {
  return `https://wa.me/?text=${encodeURIComponent(summary.sms_body)}`;
}

export function ShareSheet({
  documentId,
  scanTitle,
  memberName,
  tier = "safe",
  label = "Share",
  compact = false,
  triggerClassName,
  onOpen,
}: {
  documentId: number;
  scanTitle?: string;
  memberName?: string;
  tier?: Tier;
  label?: string;
  compact?: boolean;
  triggerClassName?: string;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<ShareSummary | null>(null);
  const [copied, setCopied] = useState<CopyKind | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function openSheet(e: React.MouseEvent) {
    e.stopPropagation();
    const next = !open;
    setOpen(next);
    if (!next) return;
    onOpen?.();
    setError("");
    if (summary) return;
    setLoading(true);
    try {
      setSummary(await shareSummary(documentId));
    } catch {
      setError("Could not load share summary. Try again.");
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }

  async function copyText(text: string, kind: CopyKind) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setError("Clipboard blocked — use Email or Text instead.");
    }
  }

  async function nativeShare() {
    if (!summary || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: summary.subject,
        text: summary.body,
      });
      setOpen(false);
    } catch {
      /* user cancelled */
    }
  }

  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className={`share-sheet-wrap${compact ? " share-sheet-wrap--compact" : ""}`} ref={wrapRef}>
      <button
        type="button"
        className={`btn btn-secondary share-sheet-trigger${compact ? " activity-row__share" : ""}${triggerClassName ? ` ${triggerClassName}` : ""}`}
        aria-label={`Share verdict: ${scanTitle ?? "check result"}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={openSheet}
      >
        <Share2 size={16} aria-hidden />
        {label}
      </button>

      {open && (
        <>
          <div className="share-sheet-backdrop" aria-hidden onClick={() => setOpen(false)} />
          <div
            className="share-sheet"
            role="dialog"
            aria-label="Share with family"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="share-sheet__head">
              <div>
                <h3 className="share-sheet__title">Share with family</h3>
                <p className="share-sheet__sub">{TIER_HINT[tier]}</p>
              </div>
              <button type="button" className="share-sheet__close" aria-label="Close" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>

            {loading ? (
              <div className="share-sheet__loading">Preparing summary…</div>
            ) : error && !summary ? (
              <p className="share-sheet__error">{error}</p>
            ) : summary ? (
              <>
                <div className="share-sheet__preview">
                  <div className="share-sheet__preview-top">
                    <span className="share-sheet__preview-label">
                      {memberName ? `${memberName} · ` : ""}
                      {scanTitle ?? "Scan result"}
                    </span>
                    <RiskBadge tier={tier} size="sm" />
                  </div>
                  <p className="share-sheet__preview-body">{summary.body.split("\n\n")[0]}</p>
                </div>

                <div className="share-sheet__channels" role="group" aria-label="Share options">
                  <button
                    type="button"
                    className="share-sheet__channel"
                    onClick={() => copyText(summary.body, "full")}
                  >
                    <span className="share-sheet__channel-icon" aria-hidden>
                      {copied === "full" ? <Check size={20} /> : <Copy size={20} />}
                    </span>
                    <span className="share-sheet__channel-label">
                      {copied === "full" ? "Copied!" : "Copy summary"}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="share-sheet__channel"
                    onClick={() => copyText(summary.sms_body, "sms")}
                  >
                    <span className="share-sheet__channel-icon" aria-hidden>
                      {copied === "sms" ? <Check size={20} /> : <Smartphone size={20} />}
                    </span>
                    <span className="share-sheet__channel-label">
                      {copied === "sms" ? "Copied!" : "Copy short text"}
                    </span>
                  </button>

                  <a className="share-sheet__channel" href={encodeMailto(summary)} onClick={() => setOpen(false)}>
                    <span className="share-sheet__channel-icon" aria-hidden>
                      <Mail size={20} />
                    </span>
                    <span className="share-sheet__channel-label">Email</span>
                  </a>

                  <a className="share-sheet__channel" href={encodeSms(summary)} onClick={() => setOpen(false)}>
                    <span className="share-sheet__channel-icon" aria-hidden>
                      <MessageSquare size={20} />
                    </span>
                    <span className="share-sheet__channel-label">Text message</span>
                  </a>

                  <a
                    className="share-sheet__channel"
                    href={encodeWhatsApp(summary)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(false)}
                  >
                    <span className="share-sheet__channel-icon share-sheet__channel-icon--wa" aria-hidden>
                      WA
                    </span>
                    <span className="share-sheet__channel-label">WhatsApp</span>
                  </a>

                  {canNativeShare && (
                    <button type="button" className="share-sheet__channel" onClick={nativeShare}>
                      <span className="share-sheet__channel-icon" aria-hidden>
                        <Share2 size={20} />
                      </span>
                      <span className="share-sheet__channel-label">More apps…</span>
                    </button>
                  )}
                </div>

                {error && <p className="share-sheet__error share-sheet__error--inline">{error}</p>}

                <p className="share-sheet__fine">
                  Personal details are removed before sharing. Only the verdict and next steps are included.
                </p>
              </>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
