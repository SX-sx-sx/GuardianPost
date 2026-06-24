"use client";

import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Mail,
  Phone,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  AlertItem,
  DocumentItem,
  familyFeed,
  householdOverview,
  HouseholdOverview,
  isOwner,
  me,
  updateAlertStatus,
  User,
} from "@/lib/api";
import { RiskBadge } from "@/components/RiskBadge";
import { ShareSheet } from "@/components/ShareSheet";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { UrgentAlertCard } from "@/components/UrgentAlertCard";
import { DeadlineList } from "@/components/DeadlineList";
import { CardSkeleton, Skeleton } from "@/components/Skeleton";
import { fadeUp, staggerContainer } from "@/lib/motion";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [overview, setOverview] = useState<HouseholdOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [focusDocId, setFocusDocId] = useState<number | null>(null);
  const [confirmResolveId, setConfirmResolveId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [feed, ov] = await Promise.all([familyFeed(), householdOverview()]);
      setDocs(feed.documents);
      setAlerts(feed.alerts);
      setOverview(ov);
      setLoadError("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("session") || msg.includes("401")) {
        router.replace("/");
      } else {
        setLoadError("Could not load household data. Please refresh.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    me()
      .then((u) => {
        if (!u) {
          router.replace("/");
          return;
        }
        if (!isOwner(u)) {
          router.replace("/check");
          return;
        }
        setUser(u);
        load();
      })
      .catch(() => router.replace("/"));
  }, [router, load]);

  async function acknowledgeAlert(id: number) {
    const alert = alerts.find((a) => a.id === id);
    if (alert?.status === "new") {
      await updateAlertStatus(id, "seen");
      // Refresh from server so all tabs stay in sync.
      await load();
    }
  }

  async function markAlert(id: number, status: string) {
    await updateAlertStatus(id, status);
    await load();
  }

  const actionableAlerts = useMemo(
    () =>
      alerts
        .filter((a) => (a.tier === "scam" || a.tier === "caution") && a.status !== "resolved")
        .sort((a, b) => {
          const tierRank = (t: string) => (t === "scam" ? 0 : 1);
          const statusRank = (s: string) => (s === "new" ? 0 : s === "seen" ? 1 : 2);
          return (
            tierRank(a.tier) - tierRank(b.tier) ||
            statusRank(a.status) - statusRank(b.status) ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        }),
    [alerts],
  );

  const urgentAlert = actionableAlerts[0];
  const urgentDoc = urgentAlert ? docs.find((d) => d.id === urgentAlert.document_id) : undefined;

  function reviewUrgentAlert() {
    if (!urgentAlert || !urgentDoc) return;
    void acknowledgeAlert(urgentAlert.id);
    setFocusDocId(urgentDoc.id);
    window.requestAnimationFrame(() => {
      document.getElementById(`activity-doc-${urgentDoc.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  const tierCounts = overview?.aggregated.tiers ?? {
    scam: docs.filter((d) => d.assessment?.tier === "scam").length,
    caution: docs.filter((d) => d.assessment?.tier === "caution").length,
    safe: docs.filter((d) => d.assessment?.tier === "safe").length,
  };

  const householdName = overview?.household_name ?? "Your household";
  const memberCount = overview?.aggregated.member_count ?? overview?.members.length ?? 0;

  const memberById = useMemo(() => {
    const map: Record<number, string> = {};
    if (overview) {
      map[overview.owner.id] = overview.owner.name;
      for (const m of overview.members) map[m.member_id] = m.name;
    }
    return map;
  }, [overview]);

  const recentDocs = useMemo(() => {
    const slice = docs.slice(0, 8);
    if (!urgentDoc) return slice;
    if (slice.some((d) => d.id === urgentDoc.id)) return slice;
    return [urgentDoc, ...slice.slice(0, 7)];
  }, [docs, urgentDoc]);

  const weeklyDigest = useMemo(() => {
    if (!docs.length) return null;
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const recent = docs.filter(d => new Date(d.created_at).getTime() > weekAgo);
    if (!recent.length) return null;
    const flagged = recent.filter(d => d.assessment?.tier === "caution" || d.assessment?.tier === "scam");
    const scams = recent.filter(d => d.assessment?.tier === "scam");
    const typeCounts: Record<string, number> = {};
    for (const d of flagged) typeCounts[d.doc_type] = (typeCounts[d.doc_type] ?? 0) + 1;
    const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
    return { total: recent.length, flagged: flagged.length, scams: scams.length, topType: topType?.[0]?.replace(/_/g, " ") };
  }, [docs]);

  return (
    <AuthenticatedLayout
      user={user}
      userName={user?.name}
      navVariant="owner"
      activePath="/dashboard"
      header={
      <header className="dash-warm-header">
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "1rem", alignItems: "flex-end" }}>
          <div>
            <h1 className="font-display" style={{ margin: 0, fontSize: "clamp(1.75rem, 3vw, 2.25rem)" }}>
              The {householdName}
            </h1>
            <p style={{ margin: "0.35rem 0 0", color: "var(--muted)" }}>
              Active monitoring for {memberCount} family member{memberCount === 1 ? "" : "s"}
            </p>
          </div>
          {overview && overview.members.length > 0 && (
            <div className="dash-face-pile" aria-label="Household members">
              {overview.members.slice(0, 4).map((m) => (
                <span key={m.member_id} className="dash-face-pile__avatar" title={m.name}>
                  {m.name.charAt(0)}
                </span>
              ))}
              {overview.members.length > 4 && (
                <span className="dash-face-pile__more">+{overview.members.length - 4}</span>
              )}
            </div>
          )}
        </div>
      </header>
      }
    >

      {loadError && (
        <div className="card" style={{ padding: "1rem", borderLeft: "4px solid var(--rust)", marginBottom: "1rem" }}>
          <p style={{ margin: 0, color: "var(--rust)", fontWeight: 600 }}>{loadError}</p>
          <button type="button" className="btn btn-secondary" style={{ marginTop: "0.5rem" }} onClick={() => { setLoadError(""); void load(); }}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ display: "grid", gap: "1rem" }}>
          <Skeleton height={84} width="100%" radius={26} />
          <CardSkeleton />
        </div>
      ) : (
        <div className="dash-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(280px, 1fr)", gap: "1.5rem", alignItems: "start" }}>
          {overview && overview.members.length === 0 && (
            <div style={{ gridColumn: "1 / -1" }}>
              <div className="card" style={{ padding: "1.4rem", borderLeft: "4px solid var(--trust)", marginBottom: "1.25rem" }}>
                <div className="eyebrow" style={{ marginBottom: "0.3rem" }}>Welcome to GuardianPost</div>
                <p style={{ margin: "0 0 0.75rem", fontWeight: 650, fontSize: "1.05rem" }}>Your household is set up — now add your family.</p>
                <p style={{ margin: "0 0 0.85rem", color: "var(--muted)", fontSize: "0.93rem" }}>
                  Add family members from the Account page. Once they log in and run their first check, you&apos;ll see their activity here.
                </p>
                <Link href="/account" className="btn btn-primary" style={{ display: "inline-flex", gap: "0.4rem" }}>
                  Add a family member →
                </Link>
              </div>
            </div>
          )}
          <section style={{ display: "grid", gap: "1.25rem" }}>
            <motion.div
              variants={staggerContainer}
              initial={false}
              animate="show"
              style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.85rem" }}
            >
              <SummaryPill label="Likely scams" value={tierCounts.scam ?? 0} color="var(--rust)" tint="var(--rustSoft)" icon={ShieldAlert} />
              <SummaryPill label="Be careful" value={tierCounts.caution ?? 0} color="var(--amberWarm)" tint="var(--amberSoft)" icon={AlertTriangle} />
              <SummaryPill label="Looks safe" value={tierCounts.safe ?? 0} color="var(--sage)" tint="var(--sageSoft)" icon={CheckCircle2} />
            </motion.div>

            {weeklyDigest && weeklyDigest.total > 0 && (
              <div className="card" style={{ padding: "1rem", marginBottom: "0.85rem", borderLeft: "4px solid var(--trust)", display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>This week&apos;s household activity</div>
                  <p style={{ margin: 0, fontSize: "0.9rem" }}>
                    <strong>{weeklyDigest.total}</strong> scan{weeklyDigest.total !== 1 ? "s" : ""} checked
                    {weeklyDigest.flagged > 0 ? ` · ${weeklyDigest.flagged} flagged` : " · all clear"}
                    {weeklyDigest.scams > 0 ? ` · ${weeklyDigest.scams} confirmed scam${weeklyDigest.scams !== 1 ? "s" : ""} caught` : ""}
                    {weeklyDigest.topType ? ` · top threat: ${weeklyDigest.topType}` : ""}
                  </p>
                </div>
              </div>
            )}

            {urgentAlert && urgentDoc && (
              <motion.div variants={fadeUp} initial={false} animate="show">
                <UrgentAlertCard
                  alert={urgentAlert}
                  doc={urgentDoc}
                  memberName={memberById[urgentDoc.uploaded_by_id]}
                  queueCount={actionableAlerts.length}
                  onReview={reviewUrgentAlert}
                  onHandled={() => setConfirmResolveId(urgentAlert.id)}
                  onShareOpen={() => acknowledgeAlert(urgentAlert.id)}
                />
              </motion.div>
            )}

            <div>
              <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>Recent activity</div>
              {docs.length === 0 ? (
                <div className="empty-state card" style={{ minHeight: 200 }}>
                  <p className="empty-state__text">
                  {memberCount === 0
                    ? "Add a family member from the Account page, then ask them to use the Security Lab."
                    : "Nothing checked yet. Ask a member to use the Security Lab."}
                </p>
                </div>
              ) : (
                <div style={{ display: "grid", gap: "0.75rem" }}>
                  {recentDocs.map((d) => (
                    <ActivityRow
                      key={d.id}
                      doc={d}
                      memberName={memberById[d.uploaded_by_id]}
                      highlighted={focusDocId === d.id}
                      onHighlightEnd={() => {
                        if (focusDocId === d.id) setFocusDocId(null);
                      }}
                    />
                  ))}
                </div>
              )}
              {docs.length > 8 && (
                <p style={{ margin: "0.75rem 0 0", fontSize: "0.88rem", color: "var(--muted)" }}>
                  Showing 8 most recent checks.{" "}
                  <button type="button" className="warm-auth-back" style={{ border: "none", background: "none", padding: 0, cursor: "pointer", font: "inherit", fontWeight: 700 }} onClick={() => router.push("/history")}>
                    View all in history →
                  </button>
                </p>
              )}
            </div>
          </section>

          <motion.aside variants={staggerContainer} initial={false} animate="show" style={{ display: "grid", gap: "1.15rem", position: "sticky", top: "1rem" }}>
            <motion.div variants={fadeUp} className="card" style={{ padding: "1.25rem" }}>
              <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>Safety toolkit</div>
              <div className="toolkit-grid">
                <Link href="/trends" className="toolkit-tile">
                  <TrendingUp size={22} style={{ marginBottom: "0.35rem", color: "var(--rust)" }} aria-hidden />
                  Trending Scams
                </Link>
                <Link href="/simulate" className="toolkit-tile">
                  <ShieldAlert size={22} style={{ marginBottom: "0.35rem", color: "var(--amberWarm)" }} aria-hidden />
                  Family Drills
                </Link>
                <Link href="/calendar" className="toolkit-tile">
                  <Calendar size={22} style={{ marginBottom: "0.35rem", color: "var(--trust)" }} aria-hidden />
                  Safety Calendar
                </Link>
                <Link href="/learn" className="toolkit-tile">
                  <BookOpen size={22} style={{ marginBottom: "0.35rem", color: "var(--sage)" }} aria-hidden />
                  Guardian Academy
                </Link>
              </div>
            </motion.div>

            <motion.div variants={fadeUp} className="card schedule-card" style={{ padding: "1.25rem" }}>
              <div className="eyebrow" style={{ marginBottom: "0.65rem" }}>Schedule</div>
              <DeadlineList />
            </motion.div>
          </motion.aside>
        </div>
      )}

      {confirmResolveId !== null && (
        <div className="card" style={{ position: "fixed", bottom: "1.5rem", left: "50%", transform: "translateX(-50%)", zIndex: 200, padding: "1rem 1.25rem", display: "flex", alignItems: "center", gap: "0.75rem", boxShadow: "0 4px 24px rgba(0,0,0,0.14)", minWidth: 300 }}>
          <span style={{ flex: 1, fontWeight: 600 }}>Mark this alert as resolved?</span>
          <button type="button" className="btn btn-primary" style={{ minHeight: 40 }} onClick={() => { void markAlert(confirmResolveId, "resolved"); setConfirmResolveId(null); }}>
            Yes, resolve
          </button>
          <button type="button" className="btn btn-secondary" style={{ minHeight: 40 }} onClick={() => setConfirmResolveId(null)}>
            Cancel
          </button>
        </div>
      )}
    </AuthenticatedLayout>
  );
}

function SummaryPill({
  label,
  value,
  color,
  tint,
  icon: Icon,
}: {
  label: string;
  value: number;
  color: string;
  tint: string;
  icon: ComponentType<{ size?: number; style?: React.CSSProperties; "aria-hidden"?: boolean }>;
}) {
  const mv = useMotionValue(0);
  const display = useTransform(mv, (v) => Math.round(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [value, mv]);

  return (
    <motion.div variants={fadeUp} className="card" style={{ padding: "1.1rem", background: tint, borderLeft: `4px solid ${color}` }}>
      <Icon size={22} style={{ color, marginBottom: "0.35rem" }} aria-hidden />
      <motion.div style={{ fontSize: "2rem", fontWeight: 800, color, lineHeight: 1.05 }}>{display}</motion.div>
      <div style={{ color: "var(--muted)", fontSize: "0.85rem", fontWeight: 650 }}>{label}</div>
    </motion.div>
  );
}

function activityTitle(doc: DocumentItem): string {
  if (doc.doc_type && doc.doc_type !== "unknown") {
    return doc.doc_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (doc.sender) return doc.sender;
  const line = doc.redacted_text?.split("\n").map((s) => s.trim()).find(Boolean) ?? "";
  if (line.length > 52) return `${line.slice(0, 52)}…`;
  if (line) return line;
  return "Checked message";
}

function messagePreview(text: string, max = 180): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max)}…`;
}

function ActivityRow({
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
