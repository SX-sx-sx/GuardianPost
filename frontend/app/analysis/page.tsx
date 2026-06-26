"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { AnalysisProfile } from "@/components/AnalysisProfile";
import { ScamOMeter } from "@/components/ScamOMeter";
import { fadeUp, staggerContainer } from "@/lib/motion";
import {
  householdAnalysis,
  HouseholdAnalysis,
  isOwner,
  me,
  myAnalysis,
  refreshHouseholdAnalysis,
  refreshMyAnalysis,
  User,
  UserAnalysis,
} from "@/lib/api";

function relativeTime(iso?: string | null): string {
  if (!iso) return "";
  // Backend timestamps are UTC but SQLite returns them without a timezone
  // suffix; append 'Z' so the browser doesn't misread them as local time.
  const norm = /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`;
  const then = new Date(norm).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? "s" : ""} ago`;
  return `${Math.round(hrs / 24)} day${hrs >= 48 ? "s" : ""} ago`;
}

const RISK_COLORS: Record<string, string> = {
  low: "var(--sage)",
  moderate: "var(--amberWarm)",
  elevated: "var(--amberWarm)",
  high: "var(--rust)",
};

const RISK_LABELS: Record<string, string> = {
  low: "Low",
  moderate: "Moderate",
  elevated: "Elevated",
  high: "High",
};

function tierFromLevel(level: string): "safe" | "caution" | "scam" {
  if (level === "high") return "scam";
  if (level === "low") return "safe";
  return "caution";
}

export default function AnalysisPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [household, setHousehold] = useState<HouseholdAnalysis | null>(null);
  const [solo, setSolo] = useState<UserAnalysis | null>(null);
  const [tab, setTab] = useState<"household" | number>("household");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    me().then(async (u) => {
      if (!u) {
        router.replace("/");
        return;
      }
      setUser(u);
      try {
        if (isOwner(u)) {
          const h = await householdAnalysis();
          setHousehold(h);
          setTab("household");
        } else {
          setSolo(await myAnalysis());
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Could not load analysis data. Please try again.");
      } finally {
        setLoading(false);
      }
    });
  }, [router]);

  async function onRefresh() {
    if (!user || refreshing) return;
    setRefreshing(true);
    setLoadError("");
    try {
      if (isOwner(user)) {
        setHousehold(await refreshHouseholdAnalysis());
      } else {
        setSolo(await refreshMyAnalysis());
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not refresh. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }

  const owner = user && isOwner(user);
  const cacheMeta = (owner ? household?._cache : solo?._cache) ?? undefined;
  const activeProfile =
    owner && household && tab !== "household"
      ? household.profiles.find((p) => p.user_id === tab)
      : owner && household && tab === "household"
        ? null
        : solo;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user?.name}
      navVariant={owner ? "owner" : "member"}
      activePath="/analysis"
      shellClass="analysis-shell"
      header={
      <header style={{ marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div className="eyebrow">{owner ? "Family risk analysis" : "My risk profile"}</div>
            <h1 className="font-display" style={{ margin: "0.35rem 0", fontSize: "clamp(1.85rem, 3vw, 2.5rem)" }}>
              {owner ? "Where your family stands" : "Your personal safety profile"}
            </h1>
          </div>
          {!loading && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.3rem" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onRefresh}
                disabled={refreshing}
                style={{ fontSize: "0.85rem", whiteSpace: "nowrap" }}
              >
                {refreshing ? (
                  <><span className="btn-spinner" aria-hidden />Refreshing…</>
                ) : (
                  "↻ Refresh analysis"
                )}
              </button>
              {cacheMeta?.generated_at && (
                <span style={{ fontSize: "0.74rem", color: "var(--muted)" }}>
                  Updated {relativeTime(cacheMeta.generated_at)}
                </span>
              )}
            </div>
          )}
        </div>
        <p style={{ margin: "0.5rem 0 0", color: "var(--muted)", maxWidth: 720, lineHeight: 1.55 }}>
          {owner
            ? "A comprehensive health check of your household's digital footprint — calm, authoritative, and non-alarmist."
            : "A personalised summary of your scam exposure, activity trends, and recommendations just for you."}
        </p>
      </header>
      }
    >

      {loadError && (
        <div className="card" style={{ padding: "1.25rem", borderLeft: "4px solid var(--rust)", marginBottom: "1rem" }}>
          <p style={{ margin: "0 0 0.75rem", color: "var(--rust)", fontWeight: 600 }}>{loadError}</p>
          <button type="button" className="btn btn-secondary" onClick={() => { setLoadError(""); setLoading(true); window.location.reload(); }}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="loading-state card">
          <div className="loading-state__spinner" />
          <p style={{ fontWeight: 700, margin: 0 }}>Analyzing activity…</p>
        </div>
      ) : owner && household ? (
        <>
          <div className="analysis-tabs" role="tablist" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "household"}
              className={`analysis-member-pill${tab === "household" ? " is-active" : ""}`}
              onClick={() => setTab("household")}
            >
              Whole household
              <span style={{ opacity: 0.85, fontSize: "0.85rem" }}>
                {household.household_inference.composite_risk_score}
              </span>
            </button>
            {household.profiles.map((p) => (
              <button
                key={p.user_id}
                type="button"
                role="tab"
                aria-selected={tab === p.user_id}
                className={`analysis-member-pill${tab === p.user_id ? " is-active" : ""}`}
                onClick={() => setTab(p.user_id)}
              >
                {p.name}
                <span style={{ opacity: 0.85, fontSize: "0.85rem" }}>{p.inference.composite_risk_score}</span>
              </button>
            ))}
          </div>

          {!loading && household && household.profiles.every(p => (p.metrics?.checks_total ?? 0) === 0) && (
            <div className="empty-state card" style={{ marginTop: "1rem" }}>
              <h2 className="empty-state__title">No household activity yet</h2>
              <p className="empty-state__text">Your household safety profile will appear here once members start checking messages.</p>
              <a href="/check" className="btn btn-primary">Run the first scan</a>
            </div>
          )}

          {tab === "household" ? (
            <motion.div variants={staggerContainer} initial="hidden" animate="show" style={{ display: "grid", gap: "1.1rem" }}>
              <motion.div variants={fadeUp} className="card" style={{ padding: "1.65rem" }}>
                <div className="profile-hero">
                  <ScamOMeter
                    score={household.household_inference.composite_risk_score}
                    tier={tierFromLevel(household.household_inference.risk_level)}
                    large
                  />
                  <div className="profile-hero__copy">
                    <div className="profile-hero__meta">
                      <span
                        className="profile-hero__pill"
                        style={{
                          background: `color-mix(in srgb, ${RISK_COLORS[household.household_inference.risk_level]} 15%, transparent)`,
                          color: RISK_COLORS[household.household_inference.risk_level],
                        }}
                      >
                        {RISK_LABELS[household.household_inference.risk_level]} household risk
                      </span>
                    </div>
                    <h2 className="font-display profile-hero__name">{household.household_name}</h2>
                    <p className="profile-hero__summary">{household.household_inference.summary}</p>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
                      <span className="trust-pill" style={{ fontSize: "0.85rem" }}>
                        {household.profiles.length} members monitored
                      </span>
                      <span className="trust-pill" style={{ fontSize: "0.85rem" }}>
                        {household.household_inference.recommendations.length} recommended actions
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {household.household_inference.member_highlights && household.household_inference.member_highlights.length > 0 && (
                <motion.div variants={fadeUp}>
                  <div className="eyebrow" style={{ marginBottom: "0.65rem" }}>Member vulnerability snapshots</div>
                  <div className="member-highlights__grid">
                    {household.household_inference.member_highlights.map((h) => {
                      const accent = RISK_COLORS[h.risk_level] || "var(--muted)";
                      const p = household.profiles.find((x) => x.name === h.name);
                      return (
                        <button
                          key={h.name}
                          type="button"
                          className="card member-highlight"
                          onClick={() => { if (p) setTab(p.user_id); }}
                          style={{ borderLeft: `4px solid ${accent}`, textAlign: "left", cursor: "pointer" }}
                        >
                          <div className="member-highlight__name">{h.name}</div>
                          <div className="member-highlight__score" style={{ color: accent }}>{h.composite_risk_score}</div>
                          <div className="member-highlight__label" style={{ color: accent }}>
                            {RISK_LABELS[h.risk_level] || h.risk_level} exposure
                          </div>
                          <div className="member-highlight__cta">View profile →</div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {household.household_inference.recommendations.length > 0 && (
                <motion.div variants={fadeUp}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                    <div className="eyebrow">Recommended countermeasures</div>
                    <button type="button" className="btn btn-secondary" style={{ minHeight: 40, fontSize: "0.85rem" }} onClick={() => router.push("/learn")}>
                      View full protocol
                    </button>
                  </div>
                  <div style={{ display: "grid", gap: "0.75rem" }}>
                    {household.household_inference.recommendations.map((r, i) => (
                      <div key={i} className="countermeasure-card">
                        <span className="countermeasure-card__num">{i + 1}</span>
                        <div>
                          <strong style={{ display: "block", marginBottom: "0.25rem" }}>{r}</strong>
                          <span className="trust-pill" style={{ fontSize: "0.78rem", padding: "0.2rem 0.6rem" }}>
                            {i === 0 ? "Critical" : i === 1 ? "Recommended" : "Physical"}
                          </span>
                        </div>
                        <button type="button" className="btn btn-primary" style={{ minHeight: 44, fontSize: "0.9rem", whiteSpace: "nowrap" }} onClick={() => router.push("/learn")}>
                          Resolve now
                        </button>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>
          ) : activeProfile ? (
            <AnalysisProfile data={activeProfile} />
          ) : null}
        </>
      ) : solo ? (
        <>
          <AnalysisProfile data={solo} />
          {!loading && solo && (solo.metrics?.checks_total ?? 0) === 0 && (
            <div className="empty-state card" style={{ marginTop: "1rem" }}>
              <h2 className="empty-state__title">No scan history yet</h2>
              <p className="empty-state__text">Your safety profile builds up as you scan messages and documents. Start with your first scan.</p>
              <a href="/check" className="btn btn-primary">Scan a message now</a>
            </div>
          )}
        </>
      ) : null}
    </AuthenticatedLayout>
  );
}
