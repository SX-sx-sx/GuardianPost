"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Search } from "lucide-react";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import { VerdictCard } from "@/components/VerdictView";
import { fadeUp, staggerContainer } from "@/lib/motion";
import { DocumentItem, DrillMember, isOwner, listDocuments, me, personalDocuments, simulationMembers, User } from "@/lib/api";

function buildPatternSummary(flagged: DocumentItem[]): string[] {
  if (flagged.length < 3) return [];
  const signalCounts: Record<string, number> = {};
  const typeCounts: Record<string, number> = {};
  for (const d of flagged) {
    typeCounts[d.doc_type] = (typeCounts[d.doc_type] ?? 0) + 1;
    for (const sig of d.assessment?.signals ?? []) {
      signalCounts[sig.label] = (signalCounts[sig.label] ?? 0) + 1;
    }
  }
  const lines: string[] = [];
  const topType = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
  if (topType && topType[1] > 1) {
    lines.push(`Most flagged document type: ${topType[0].replace(/_/g, " ")} (${topType[1]} checks).`);
  }
  const topSignals = Object.entries(signalCounts)
    .filter(([, c]) => c > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label]) => label);
  if (topSignals.length > 0) {
    lines.push(`Repeated signals: ${topSignals.join(", ")}.`);
  }
  const scamCount = flagged.filter((d) => d.assessment?.tier === "scam").length;
  if (scamCount > 0) {
    lines.push(`${scamCount} confirmed scam${scamCount > 1 ? "s" : ""} in your history — you are helping protect your household.`);
  }
  return lines;
}

type Filter = "all" | "safe" | "caution" | "scam";

const FILTER_LABELS: Record<Filter, string> = {
  all: "Everything",
  safe: "Safe",
  caution: "Caution",
  scam: "Scams",
};

export default function HistoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [allDocs, setAllDocs] = useState<DocumentItem[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [scope, setScope] = useState<"mine" | "household">("mine");
  const [memberNames, setMemberNames] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    me().then((u) => {
      if (!u) router.replace("/");
      else {
        setUser(u);
        const loadData = listDocuments()
          .then((d) => {
            setAllDocs(d);
            setDocs(personalDocuments(d, u));
            setLoadError("");
          })
          .catch(() => setLoadError("Could not load your history. Please try again."))
          .finally(() => setLoading(false));
        if (isOwner(u)) {
          simulationMembers().then((members: DrillMember[]) => {
            const map: Record<number, string> = { [u.id]: u.name };
            for (const m of members) map[m.id] = m.name;
            setMemberNames(map);
          }).catch(() => {});
        }
        return loadData;
      }
    });
  }, [router]);

  const activeDocs = user && isOwner(user) && scope === "household" ? allDocs : docs;

  const patternLines = useMemo(() => {
    const flagged = activeDocs.filter((d) => d.assessment?.tier === "caution" || d.assessment?.tier === "scam");
    return buildPatternSummary(flagged);
  }, [activeDocs]);

  const counts = useMemo(() => {
    const c = { all: activeDocs.length, safe: 0, caution: 0, scam: 0 };
    for (const d of activeDocs) {
      if (d.assessment) c[d.assessment.tier]++;
    }
    return c;
  }, [activeDocs]);

  const filtered = activeDocs.filter((d) => filter === "all" || d.assessment?.tier === filter);

  if (!user) return null;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user?.name}
      activePath="/history"
      header={
        <WarmPageHeader
          eyebrow="Check history"
          title="Everything you've scanned"
          subtitle="Bills, messages and notices — with the original text, signals, and your verdict for each one."
        />
      }
    >
      {user && isOwner(user) && (
        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.85rem" }}>
          <button
            type="button"
            className={`btn ${scope === "mine" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => { setScope("mine"); setFilter("all"); }}
          >
            My checks
          </button>
          <button
            type="button"
            className={`btn ${scope === "household" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => { setScope("household"); setFilter("all"); }}
          >
            Whole household
          </button>
        </div>
      )}
      {patternLines.length > 0 && !loading && (
        <div className="card" style={{ padding: "1rem", marginBottom: "1rem", borderLeft: "4px solid var(--trust)" }}>
          <div className="eyebrow" style={{ marginBottom: "0.5rem" }}>Patterns noticed</div>
          <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.3rem", fontSize: "0.9rem" }}>
            {patternLines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      )}

      <div className="history-filters">
        {(Object.keys(FILTER_LABELS) as Filter[]).map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              className={`history-filter${active ? " is-active" : ""}`}
              onClick={() => setFilter(f)}
              aria-pressed={active}
            >
              {f !== "all" && (
                <span
                  className="history-filter__dot"
                  style={{
                    background:
                      f === "safe" ? "var(--safe)" :
                      f === "caution" ? "var(--caution)" :
                      "var(--scam)",
                  }}
                  aria-hidden
                />
              )}
              {FILTER_LABELS[f]}
              <span className="history-filter__count">{counts[f]}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="card" style={{ padding: "1.25rem", borderLeft: "4px solid var(--rust)", marginBottom: "1rem" }}>
          <p style={{ margin: "0 0 0.75rem", color: "var(--rust)", fontWeight: 600 }}>{loadError}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (!user) return;
              setLoading(true);
              setLoadError("");
              listDocuments()
                .then((d) => { setAllDocs(d); setDocs(personalDocuments(d, user)); })
                .catch(() => setLoadError("Could not load your history. Please try again."))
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
          <p style={{ color: "var(--muted)", margin: 0 }}>Loading your history…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state card">
          <Search className="empty-state__icon" size={48} strokeWidth={1.5} color="var(--rust)" aria-hidden />
          <h2 className="empty-state__title">
            {filter === "all" ? "Nothing checked yet" : `No ${FILTER_LABELS[filter].toLowerCase()} checks`}
          </h2>
          <p className="empty-state__text">Run a check to start building your history.</p>
          <button type="button" className="btn btn-primary" onClick={() => router.push("/check")}>
            Check something
          </button>
        </div>
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="show"
          style={{ display: "grid", gap: "1rem" }}
        >
          {filtered.map((d) => (
            <motion.div key={d.id} variants={fadeUp}>
              <div
                className="history-row__meta"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
                onClick={() => setExpandedId(prev => prev === d.id ? null : d.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setExpandedId(prev => prev === d.id ? null : d.id); }}
                aria-expanded={expandedId === d.id}
              >
                <div style={{ display: "flex", gap: "0.65rem", alignItems: "center", flexWrap: "wrap" }}>
                  <span
                    style={{
                      display: "inline-block", width: 10, height: 10, borderRadius: "50%", flexShrink: 0,
                      background: d.assessment?.tier === "scam" ? "var(--scam)" : d.assessment?.tier === "caution" ? "var(--caution)" : "var(--safe)",
                    }}
                    aria-hidden
                  />
                  <span style={{ fontWeight: 600, fontSize: "0.9rem", textTransform: "capitalize" }}>{d.doc_type.replace(/_/g, " ")}</span>
                  {scope === "household" && d.uploaded_by_id !== user?.id && (
                    <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>
                      {memberNames[d.uploaded_by_id] ?? `Member #${d.uploaded_by_id}`}
                    </span>
                  )}
                  <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>{new Date(d.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
                </div>
                <span style={{ color: "var(--muted)", fontSize: "0.82rem", flexShrink: 0 }}>{expandedId === d.id ? "▲ Hide" : "▼ Show"}</span>
              </div>
              {expandedId === d.id && <VerdictCard doc={d} />}
            </motion.div>
          ))}
        </motion.div>
      )}
    </AuthenticatedLayout>
  );
}
