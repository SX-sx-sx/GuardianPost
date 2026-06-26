"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, BookOpen, Shield, Target, Users } from "lucide-react";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import { RiskBadge } from "@/components/RiskBadge";
import { inboxFeed, markInboxSeen, archiveInboxItem, clearInbox, me, sendReminder, InboxItem, User } from "@/lib/api";

const KIND_STYLE: Record<string, { color: string; icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }> }> = {
  scan: { color: "var(--scam)", icon: Shield },
  training: { color: "var(--trust)", icon: BookOpen },
  drill: { color: "var(--amberWarm, #e08c3b)", icon: Target },
  household: { color: "var(--muted)", icon: Users },
};

export default function AlertsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [remindedIds, setRemindedIds] = useState<Set<string>>(new Set());
  const [remindError, setRemindError] = useState<string | null>(null);
  const [view, setView] = useState<"active" | "archived">("active");
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<InboxItem | null>(null);

  function loadInbox(v: "active" | "archived" = view) {
    setLoading(true);
    inboxFeed(v)
      .then((rows) => { setItems(rows); setError(""); if (v === "active") markInboxSeen().catch(() => {}); })
      .catch(() => setError("Could not load your inbox. Please try again."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    me().then((u) => {
      if (!u) { router.replace("/"); return; }
      setUser(u);
      loadInbox(view);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, view]);

  async function archive(item: InboxItem, archived: boolean) {
    setItems((prev) => prev.filter((i) => i.id !== item.id));  // optimistic
    try {
      await archiveInboxItem(item.id, archived);
    } catch {
      loadInbox();  // restore on failure
    }
  }

  async function onClearAll() {
    if (busy || items.length === 0) return;
    setBusy(true);
    try {
      await clearInbox();
      loadInbox("active");
    } finally {
      setBusy(false);
    }
  }

  async function remind(item: InboxItem) {
    if (remindingId === item.id) return;
    const match = item.id.match(/^alert-(\d+)$/);
    if (!match) return;
    const alertId = parseInt(match[1], 10);
    setRemindingId(item.id);
    try {
      await sendReminder(alertId);
      setRemindedIds((prev) => new Set(prev).add(item.id));
    } catch {
      setRemindError("Couldn't send reminder — try again.");
      setTimeout(() => setRemindError(null), 4000);
    } finally {
      setRemindingId(null);
    }
  }

  const sortedItems = useMemo(() => {
    const tierOrder = (item: InboxItem) => {
      if (item.kind !== "scan") return 3;
      if (item.tier === "scam") return 0;
      if (item.tier === "caution") return 1;
      return 2;
    };
    return [...items].sort((a, b) => {
      const tierDiff = tierOrder(a) - tierOrder(b);
      if (tierDiff !== 0) return tierDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [items]);

  if (!user) return null;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user.name}
      activePath="/alerts"
      header={
        <WarmPageHeader
          eyebrow="Inbox"
          title="Your inbox"
          subtitle="Scam alerts, household notices, and drill reminders sent to you."
        />
      }
    >
      {error && (
        <div className="card" style={{ padding: "1.25rem", borderLeft: "4px solid var(--rust)", marginBottom: "1rem" }}>
          <p style={{ margin: "0 0 0.75rem", color: "var(--rust)", fontWeight: 600 }}>{error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setLoading(true);
              setError("");
              inboxFeed()
                .then(setItems)
                .catch(() => setError("Could not load your alerts. Please try again."))
                .finally(() => setLoading(false));
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        <div className="inbox-tabs">
          <button type="button" className={`btn ${view === "active" ? "btn-primary" : "btn-secondary"}`} onClick={() => setView("active")} style={{ fontSize: "0.85rem" }}>
            Inbox
          </button>
          <button type="button" className={`btn ${view === "archived" ? "btn-primary" : "btn-secondary"}`} onClick={() => setView("archived")} style={{ fontSize: "0.85rem" }}>
            Archived
          </button>
        </div>
        {view === "active" && sortedItems.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={onClearAll} disabled={busy} style={{ fontSize: "0.85rem" }}>
            {busy ? "Clearing…" : "🗑️ Clear all"}
          </button>
        )}
      </div>

      {loading ? (
        <div className="loading-state card" style={{ minHeight: 220 }}>
          <div className="loading-state__spinner" aria-hidden />
          <p style={{ color: "var(--muted)", margin: 0 }}>Loading inbox…</p>
        </div>
      ) : sortedItems.length === 0 ? (
        <div className="empty-state card">
          <Bell className="empty-state__icon" size={48} strokeWidth={1.5} color="var(--rust)" aria-hidden />
          <h2 className="empty-state__title">{view === "archived" ? "Nothing archived" : "Inbox zero — nicely done"}</h2>
          <p className="empty-state__text">
            {view === "archived"
              ? "Items you archive will be kept here."
              : "When your household owner flags a suspicious message or sends a drill, it will appear here."}
          </p>
          {view === "archived" && (
            <button type="button" className="btn btn-secondary" onClick={() => setView("active")}>Back to inbox</button>
          )}
        </div>
      ) : (
        <div style={{ display: "grid", gap: "0.85rem" }}>
          {sortedItems.map((item) => (
            <div
              key={item.id}
              className="card"
              style={{
                padding: "1.1rem 1.2rem",
                borderLeft: `4px solid ${item.kind === "scan" ? (item.tier === "scam" ? "var(--rust)" : item.tier === "caution" ? "var(--caution)" : "var(--muted)") : (KIND_STYLE[item.kind]?.color ?? "var(--muted)")}`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem", flexWrap: "wrap" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.3rem" }}>
                    {item.unread && <span className="chip" style={{ background: "var(--rust)", color: "#fff", fontSize: "0.72rem" }}>New</span>}
                    <span className="chip" style={{ fontSize: "0.72rem", textTransform: "capitalize" }}>{item.kind}</span>
                  </div>
                  <p style={{ fontWeight: 700, margin: "0 0 0.25rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    {(() => { const KindIcon = KIND_STYLE[item.kind]?.icon; return KindIcon ? <KindIcon size={16} aria-hidden /> : null; })()}
                    {item.title}</p>
                  <p style={{ color: "var(--text-muted)", margin: 0, fontSize: "0.9rem" }}>{item.body}</p>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.4rem" }}>
                  {item.tier && <RiskBadge tier={item.tier as "safe" | "caution" | "scam"} size="sm" />}
                  <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                    {new Date(item.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setDetail(item)}>
                  View details
                </button>
                {item.kind === "scan" && item.id.startsWith("alert-") && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={remindingId === item.id || remindedIds.has(item.id)}
                    onClick={() => void remind(item)}
                  >
                    {remindedIds.has(item.id) ? "Reminder sent ✓" : remindingId === item.id ? "Sending…" : "Remind me"}
                  </button>
                )}
                {view === "active" ? (
                  <button type="button" className="btn btn-secondary" onClick={() => void archive(item, true)}>
                    Archive
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary" onClick={() => void archive(item, false)}>
                    Restore
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {remindError && (
        <div style={{ position: "fixed", bottom: "1.5rem", left: "50%", transform: "translateX(-50%)", background: "var(--rust)", color: "#fff", padding: "0.65rem 1.25rem", borderRadius: 10, fontSize: "0.9rem", zIndex: 999, maxWidth: "calc(100vw - 2rem)", textAlign: "center" }}>
          {remindError}
        </div>
      )}

      {detail && (
        <div className="inbox-modal__backdrop" role="dialog" aria-modal="true" aria-label="Alert details" onClick={() => setDetail(null)}>
          <div className="inbox-modal card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="inbox-modal__close" aria-label="Close" onClick={() => setDetail(null)}>✕</button>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem", flexWrap: "wrap" }}>
              <span className="chip" style={{ fontSize: "0.72rem", textTransform: "capitalize" }}>{detail.kind}</span>
              {detail.tier && <RiskBadge tier={detail.tier as "safe" | "caution" | "scam"} size="sm" />}
              <span style={{ color: "var(--text-muted)", fontSize: "0.8rem", marginLeft: "auto" }}>
                {new Date(detail.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </span>
            </div>
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.15rem" }}>{detail.title}</h3>
            <p style={{ margin: 0, color: "var(--text-muted)", lineHeight: 1.55 }}>{detail.body}</p>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.25rem", flexWrap: "wrap" }}>
              {detail.href && (
                <Link href={detail.href} className="btn btn-primary" style={{ display: "inline-flex" }}>
                  Open full record
                </Link>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setDetail(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </AuthenticatedLayout>
  );
}
