"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, BookOpen, Shield, Target, Users } from "lucide-react";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import { RiskBadge } from "@/components/RiskBadge";
import { inboxFeed, markInboxSeen, me, sendReminder, InboxItem, User } from "@/lib/api";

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

  useEffect(() => {
    me().then((u) => {
      if (!u) { router.replace("/"); return; }
      setUser(u);
      inboxFeed()
        .then((rows) => { setItems(rows); setError(""); markInboxSeen().catch(() => {}); })
        .catch(() => setError("Could not load your alerts. Please try again."))
        .finally(() => setLoading(false));
    });
  }, [router]);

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
          eyebrow="Alerts"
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

      {loading ? (
        <div className="loading-state card" style={{ minHeight: 220 }}>
          <div className="loading-state__spinner" aria-hidden />
          <p style={{ color: "var(--muted)", margin: 0 }}>Loading alerts…</p>
        </div>
      ) : sortedItems.length === 0 ? (
        <div className="empty-state card">
          <Bell className="empty-state__icon" size={48} strokeWidth={1.5} color="var(--rust)" aria-hidden />
          <h2 className="empty-state__title">No alerts yet</h2>
          <p className="empty-state__text">When your household owner flags a suspicious message or sends a drill, it will appear here.</p>
          <Link href="/check" className="btn btn-primary">Check a message</Link>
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
                {item.href && (
                  <Link href={item.href} className="btn btn-secondary" style={{ display: "inline-flex" }}>
                    View details
                  </Link>
                )}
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
              </div>
            </div>
          ))}
        </div>
      )}
      {remindError && (
        <div style={{ position: "fixed", bottom: "1.5rem", left: "50%", transform: "translateX(-50%)", background: "var(--rust)", color: "#fff", padding: "0.65rem 1.25rem", borderRadius: 10, fontSize: "0.9rem", zIndex: 999, whiteSpace: "nowrap" }}>
          {remindError}
        </div>
      )}
    </AuthenticatedLayout>
  );
}
