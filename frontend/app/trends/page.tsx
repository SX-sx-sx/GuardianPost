"use client";

import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { motion } from "framer-motion";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import { fadeUp, staggerContainer } from "@/lib/motion";
import { me, trendingScams, TrendingScam, User, listDocuments, personalDocuments, DocumentItem } from "@/lib/api";

async function shareScam(t: TrendingScam) {
  const text = `⚠️ Trending scam alert: "${t.title}"\n\n${t.summary}\n\nRed flags: ${t.signs.slice(0, 3).join("; ")}.\n\nStay safe with GuardianPost.`;
  if (typeof navigator !== "undefined" && navigator.share) {
    try { await navigator.share({ title: t.title, text }); return; } catch { /* user cancelled */ }
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* clipboard access denied — fail silently */
  }
}

const SEVERITY_COLORS: Record<string, { fg: string; bg: string; label: string }> = {
  critical: { fg: "var(--scam)", bg: "var(--scam-bg)", label: "Critical" },
  high:     { fg: "var(--scam)", bg: "var(--scam-bg)", label: "High" },
  moderate: { fg: "var(--caution)", bg: "var(--caution-bg)", label: "Moderate" },
  low:      { fg: "var(--muted)", bg: "var(--cream)", label: "Low" },
};

function buildUserKeywords(docs: DocumentItem[]): Set<string> {
  const words = new Set<string>();
  for (const d of docs) {
    words.add(d.doc_type.replace(/_/g, " "));
    for (const sig of d.assessment?.signals ?? []) {
      sig.label.toLowerCase().split(/\s+/).forEach((w) => words.add(w));
    }
  }
  return words;
}

function trendMatchesUser(t: TrendingScam, keywords: Set<string>): boolean {
  if (keywords.size === 0) return false;
  const haystack = `${t.title} ${t.summary} ${t.signs.join(" ")}`.toLowerCase();
  for (const kw of keywords) {
    if (kw.length > 3 && haystack.includes(kw)) return true;
  }
  return false;
}

export default function TrendsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [trends, setTrends] = useState<TrendingScam[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [userKeywords, setUserKeywords] = useState<Set<string>>(new Set());

  useEffect(() => {
    me().then((u) => {
      setUser(u ?? null);
      if (u) {
        listDocuments().then((docs) => {
          setUserKeywords(buildUserKeywords(personalDocuments(docs, u)));
        }).catch(() => {});
      }
    });
    trendingScams().then((t) => {
      setTrends(t);
      setLoading(false);
    });
  }, []);

  return (
    <AuthenticatedLayout
      user={user}
      userName={user?.name}
      activePath="/trends"
      header={
        <WarmPageHeader
          eyebrow="Trending scams"
          title="What's circulating right now"
          subtitle="Known scam patterns to watch for. Share with anyone you think might be a target."
        />
      }
    >

      {loading ? (
        <div className="loading-state card" style={{ minHeight: 220 }}>
          <div className="loading-state__spinner" aria-hidden />
          <p style={{ color: "var(--muted)", margin: 0 }}>Loading trends…</p>
        </div>
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="show"
          style={{ display: "grid", gap: "0.85rem" }}
        >
          {trends.map((t) => {
            const s = SEVERITY_COLORS[t.severity] || SEVERITY_COLORS.low;
            const relevant = trendMatchesUser(t, userKeywords);
            return (
              <motion.div
                key={t.id}
                variants={fadeUp}
                whileHover={{ y: -2 }}
                className="trend-card card"
                style={{ borderLeft: `4px solid ${s.fg}` }}
              >
                <div className="trend-card__head">
                  <div>
                    <strong style={{ fontSize: "1.05rem" }}>{t.title}</strong>
                    <div style={{ marginTop: "0.3rem", display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      <span className="chip" style={{ fontSize: "0.72rem" }}>📍 {t.region}</span>
                      <span
                        className="chip"
                        style={{ background: s.bg, color: s.fg, borderColor: "transparent", fontSize: "0.72rem", fontWeight: 700 }}
                      >
                        {s.label} severity
                      </span>
                      {relevant && (
                        <span className="chip" style={{ background: "var(--caution-bg)", color: "var(--caution)", borderColor: "transparent", fontSize: "0.72rem", fontWeight: 700 }}>
                          Matches your scans
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <p style={{ margin: "0.85rem 0 0.8rem", color: "var(--ink)" }}>{t.summary}</p>
                <div className="trend-card__flags">
                  <div className="eyebrow" style={{ marginBottom: "0.45rem" }}>Red flags to watch for</div>
                  <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.3rem", fontSize: "0.93rem" }}>
                    {t.signs.map((sign) => <li key={sign}>{sign}</li>)}
                  </ul>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ marginTop: "0.85rem", display: "inline-flex", gap: "0.4rem", fontSize: "0.85rem" }}
                  onClick={async () => {
                    await shareScam(t);
                    setSharedId(t.id);
                    setTimeout(() => setSharedId(null), 2500);
                  }}
                >
                  <Share2 size={15} aria-hidden />
                  {sharedId === t.id ? "Copied!" : "Share warning"}
                </button>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </AuthenticatedLayout>
  );
}
