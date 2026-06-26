"use client";

import { motion } from "framer-motion";
import { RiskBadge } from "./RiskBadge";
import { ScamOMeter } from "./ScamOMeter";
import { fadeUp, staggerContainer } from "@/lib/motion";
import type { UserAnalysis } from "@/lib/api";

const RISK_COLORS: Record<string, string> = {
  low: "var(--safe)",
  moderate: "var(--caution)",
  elevated: "var(--caution)",
  high: "var(--scam)",
};

const RISK_LABELS: Record<string, string> = {
  low: "Low exposure",
  moderate: "Moderate exposure",
  elevated: "Elevated exposure",
  high: "High exposure",
};

const TREND_LABEL: Record<string, { label: string; tone: string }> = {
  improving: { label: "Improving", tone: "var(--safe)" },
  stable:    { label: "Steady",    tone: "var(--text-muted)" },
  worsening: { label: "Worsening", tone: "var(--scam)" },
};

function tierFromLevel(level: string): "safe" | "caution" | "scam" {
  if (level === "high") return "scam";
  if (level === "low") return "safe";
  return "caution";
}

export function AnalysisProfile({ data }: { data: UserAnalysis }) {
  const inf = data.inference;
  const m = data.metrics;
  const tiers = m.tiers ?? { safe: 0, caution: 0, scam: 0 };
  const trend = TREND_LABEL[String(m.risk_trend ?? "stable")] || TREND_LABEL.stable;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="analysis-profile"
      style={{ display: "grid", gap: "1.1rem" }}
    >
      {/* ── Hero: gauge + composite verdict ── */}
      <motion.div variants={fadeUp} className="glass glass-strong glow-brand analysis-hero" style={{ padding: "1.6rem" }}>
        <div className="profile-hero">
          <ScamOMeter score={inf.composite_risk_score} tier={tierFromLevel(inf.risk_level)} large />
          <div className="profile-hero__copy">
            <div className="profile-hero__meta">
              <span className="profile-hero__pill" style={{ background: `color-mix(in srgb, ${RISK_COLORS[inf.risk_level] ?? "var(--text-muted)"} 12%, transparent)`, color: RISK_COLORS[inf.risk_level] ?? "var(--text-muted)" }}>
                {RISK_LABELS[inf.risk_level] || inf.risk_level}
              </span>
              <span className="profile-hero__source">
                {inf.source === "ai" ? "AI-generated analysis" : "Rules-based analysis"}
              </span>
            </div>
            <h2 className="font-display profile-hero__name">{data.name}</h2>
            <p className="profile-hero__summary">{inf.summary}</p>
            {inf.outlook && (
              <p className="profile-hero__outlook">
                <span className="eyebrow" style={{ display: "inline", marginRight: "0.5rem" }}>Outlook</span>
                {inf.outlook}
              </p>
            )}
          </div>
        </div>
      </motion.div>

      {/* ── Activity metrics ── */}
      <motion.div variants={fadeUp} className="analysis-metrics-grid">
        <MetricCard icon="🔍" label="Scans run" value={String(m.checks_total ?? 0)} />
        <MetricCard
          icon="📈"
          label="Avg risk score"
          value={String(m.avg_score ?? 0)}
          accent={(m.avg_score ?? 0) >= 55 ? "var(--scam)" : (m.avg_score ?? 0) >= 20 ? "var(--caution)" : "var(--safe)"}
        />
        <MetricCard icon="📉" label="Trend" value={trend.label} accent={trend.tone} />
        <MetricCard icon="🎓" label="Quiz avg" value={m.avg_quiz_percent != null ? `${m.avg_quiz_percent}%` : "—"} />
        <MetricCard
          icon="🛡️"
          label="Drill pass rate"
          value={m.drill_pass_rate != null ? `${m.drill_pass_rate}%` : "—"}
          accent={
            m.drill_pass_rate == null ? undefined : m.drill_pass_rate >= 80 ? "var(--safe)" : m.drill_pass_rate >= 50 ? "var(--caution)" : "var(--scam)"
          }
        />
        <MetricCard icon="🎮" label="Games played" value={String(m.games_played ?? 0)} />
      </motion.div>

      {/* ── Verdict mix + Top signals ── */}
      <motion.div variants={fadeUp} className="analysis-split">
        <div className="glass" style={{ padding: "1.15rem" }}>
          <div className="eyebrow">Verdict mix</div>
          <div className="verdict-mix">
            <VerdictMixRow tier="safe" count={tiers.safe} total={(tiers.safe + tiers.caution + tiers.scam) || 1} />
            <VerdictMixRow tier="caution" count={tiers.caution} total={(tiers.safe + tiers.caution + tiers.scam) || 1} />
            <VerdictMixRow tier="scam" count={tiers.scam} total={(tiers.safe + tiers.caution + tiers.scam) || 1} />
          </div>
        </div>
        <div className="glass" style={{ padding: "1.15rem" }}>
          <div className="eyebrow">Top scam signals seen</div>
          {data.top_signals.length === 0 ? (
            <p style={{ color: "var(--text-muted)", margin: "0.6rem 0 0" }}>None recorded yet.</p>
          ) : (
            <ul className="signal-bars">
              {data.top_signals.slice(0, 6).map((s) => {
                const maxCount = Math.max(...data.top_signals.map((x) => x.count));
                const pct = maxCount > 0 ? (s.count / maxCount) * 100 : 0;
                return (
                  <li key={s.id} className="signal-bar">
                    <span className="signal-bar__label">{s.label}</span>
                    <span className="signal-bar__track">
                      <span className="signal-bar__fill" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="signal-bar__count">{s.count}×</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </motion.div>

      {/* ── Issues faced ── */}
      {data.issues_faced.length > 0 && (
        <motion.div variants={fadeUp} className="glass glass-strong" style={{ padding: "1.15rem" }}>
          <div className="eyebrow">Where the threats came from</div>
          <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.7rem" }}>
            {data.issues_faced.map((issue) => (
              <div key={issue.category} className="analysis-issue-row">
                <strong style={{ textTransform: "capitalize" }}>{issue.category.replace(/_/g, " ")}</strong>
                <span style={{ color: "var(--text-muted)" }}>
                  {issue.count} encounter{issue.count > 1 ? "s" : ""} · peak score {issue.max_score}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ── Patterns + Vulnerabilities ── */}
      <motion.div variants={fadeUp} className="analysis-split">
        <div className="glass" style={{ padding: "1.15rem" }}>
          <div className="eyebrow">Patterns we noticed</div>
          {inf.scam_patterns.length === 0 ? (
            <p style={{ color: "var(--text-muted)", margin: "0.6rem 0 0" }}>No clear patterns yet — keep checking new messages.</p>
          ) : (
            <ul className="bullet-list">
              {inf.scam_patterns.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          )}
        </div>
        <div className="glass" style={{ padding: "1.15rem" }}>
          <div className="eyebrow">Where {data.name.split(" ")[0]} is most exposed</div>
          {inf.vulnerabilities.length === 0 ? (
            <p style={{ color: "var(--text-muted)", margin: "0.6rem 0 0" }}>No known gaps — great work!</p>
          ) : (
            <ul className="bullet-list bullet-list--muted">
              {inf.vulnerabilities.map((v, i) => <li key={i}>{v}</li>)}
            </ul>
          )}
        </div>
      </motion.div>

      {/* ── Recommendations ── */}
      {inf.recommendations.length > 0 && (
        <motion.div variants={fadeUp} className="glass recommendations-card">
          <div className="eyebrow">Recommended next steps</div>
          <ol className="recommendations-list">
            {inf.recommendations.map((r, i) => (
              <li key={i}>
                <span className="recommendations-list__num">{i + 1}</span>
                <span>{r}</span>
              </li>
            ))}
          </ol>
        </motion.div>
      )}

      {/* ── Recent checks ── */}
      {data.recent_checks.length > 0 && (
        <motion.div variants={fadeUp} className="glass" style={{ padding: "1.15rem" }}>
          <div className="eyebrow">Recent checks</div>
          <div style={{ display: "grid", gap: "0.45rem", marginTop: "0.55rem" }}>
            {data.recent_checks.map((c) => (
              <div key={c.document_id} className="recent-check-row">
                <span style={{ textTransform: "capitalize" }}>{c.doc_type.replace(/_/g, " ")}</span>
                <span style={{ display: "flex", gap: "0.55rem", alignItems: "center" }}>
                  <RiskBadge tier={c.tier} size="sm" />
                  <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                    {new Date(c.created_at).toLocaleDateString()}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

function MetricCard({
  icon, label, value, accent,
}: {
  icon: string; label: string; value: string; accent?: string;
}) {
  return (
    <div className="card analysis-metric-card">
      <span className="metric-card__icon" aria-hidden>{icon}</span>
      <span className="metric-card__label">{label}</span>
      <span className="metric-card__value" style={accent ? { color: accent } : undefined}>{value}</span>
    </div>
  );
}

function VerdictMixRow({ tier, count, total }: { tier: "safe" | "caution" | "scam"; count: number; total: number }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="verdict-mix__row">
      <RiskBadge tier={tier} size="sm" />
      <div className="verdict-mix__track">
        <div className="verdict-mix__fill" style={{ width: `${pct}%`, background: `var(--${tier})` }} />
      </div>
      <strong style={{ minWidth: 28, textAlign: "right" }}>{count}</strong>
    </div>
  );
}
