"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import {
  DrillMember,
  DrillType,
  isOwner,
  listNotifications,
  me,
  sendSimulation,
  simulationDrillTypes,
  simulationHistory,
  simulationMembers,
  SimulationItem,
  User,
} from "@/lib/api";

export default function SimulatePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [members, setMembers] = useState<DrillMember[]>([]);
  const [drillTypes, setDrillTypes] = useState<DrillType[]>([]);
  const [memberId, setMemberId] = useState<number | "">("");
  const [scamType, setScamType] = useState("utility");
  const [history, setHistory] = useState<SimulationItem[]>([]);
  const [notifications, setNotifications] = useState<{ channel: string; body: string }[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const typeLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of drillTypes) map[t.id] = t.label;
    return map;
  }, [drillTypes]);

  useEffect(() => {
    me().then((u) => {
      if (!u || !isOwner(u)) router.replace(u ? "/check" : "/");
      else {
        setUser(u);
        Promise.all([
          simulationHistory(),
          listNotifications(),
          simulationMembers(),
          simulationDrillTypes(),
        ])
          .then(([hist, notifs, mems, types]) => {
            setHistory(hist);
            setNotifications(notifs.slice(0, 8));
            setMembers(mems);
            setDrillTypes(types);
            if (mems.length > 0) setMemberId(mems[0].id);
            if (types.length > 0) setScamType(types[0].id);
          })
          .catch(() => {
            setError("Could not load drill data. Please refresh the page.");
          });
      }
    });
  }, [router]);

  const memberStats = useMemo(() => {
    const nameToId: Record<string, number> = {};
    for (const m of members) nameToId[m.name] = m.id;
    const stats: Record<number, { sent: number; passed: number; failedTypes: Record<string, number> }> = {};
    for (const h of history) {
      const id = nameToId[h.senior_name];
      if (!id) continue;
      if (!stats[id]) stats[id] = { sent: 0, passed: 0, failedTypes: {} };
      stats[id].sent++;
      if (h.response === "passed") stats[id].passed++;
      else if (h.response === "failed") {
        stats[id].failedTypes[h.scam_type] = (stats[id].failedTypes[h.scam_type] ?? 0) + 1;
      }
    }
    return stats;
  }, [history, members]);

  const selectedMember = members.find((m) => m.id === memberId);

  const suggestedDrillType = useMemo(() => {
    if (!selectedMember) return null;
    const s = memberStats[selectedMember.id];
    if (!s || !Object.keys(s.failedTypes).length) return null;
    return Object.entries(s.failedTypes).sort((a, b) => b[1] - a[1])[0][0];
  }, [memberStats, selectedMember]);

  async function send() {
    if (!selectedMember) {
      setError("Choose a household member for this drill.");
      return;
    }
    setError("");
    setMsg("");
    setSending(true);
    try {
      const sim = await sendSimulation(selectedMember.name, scamType);
      setMsg(`Drill sent to ${sim.senior_name}. They'll see it on their Check page.`);
      simulationHistory().then(setHistory);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send drill.");
    } finally {
      setSending(false);
    }
  }

  if (!user) return null;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user.name}
      navVariant="owner"
      activePath="/simulate"
      header={
        <WarmPageHeader
          eyebrow="Practice drills"
          title="Phishing drills"
          subtitle="Send a safe practice scam to a family member. Mistakes become learning moments."
        />
      }
    >
      <div className="card" style={{ padding: "1.25rem", margin: "0 0 1.25rem" }}>
        <div className="eyebrow">Send a drill</div>
        <div style={{ display: "grid", gap: "0.65rem", marginTop: "0.5rem" }}>
          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            Family member
            {members.length === 0 ? (
              <div style={{ margin: "0.5rem 0 0", padding: "0.85rem", background: "var(--surface-2)", borderRadius: 10 }}>
                <p style={{ margin: "0 0 0.35rem", fontWeight: 650 }}>No family members added yet.</p>
                <p style={{ margin: "0 0 0.5rem", color: "var(--muted)", fontSize: "0.9rem", fontWeight: 400 }}>
                  Drills send a realistic (but fake) scam message to a family member so they can practise spotting it safely — no real risk involved.
                </p>
                <a href="/account" style={{ color: "var(--rust)", fontWeight: 700, fontSize: "0.9rem" }}>
                  Add a member from Account →
                </a>
              </div>
            ) : (
              <select
                className="input"
                style={{ marginTop: "0.25rem" }}
                value={memberId}
                onChange={(e) => setMemberId(Number(e.target.value))}
              >
                {members.map((m) => {
                    const s = memberStats[m.id];
                    const statsLabel = s && s.sent > 0
                      ? ` · ${Math.round((s.passed / s.sent) * 100)}% pass rate (${s.sent} drill${s.sent > 1 ? "s" : ""})`
                      : " · no drills yet";
                    return (
                      <option key={m.id} value={m.id}>
                        {m.name}{m.age_band ? ` · ${m.age_band.replace("_", " ")}` : ""}{statsLabel}
                      </option>
                    );
                  })}
              </select>
            )}
          </label>
          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            Drill type
            <select className="input" style={{ marginTop: "0.25rem" }} value={scamType} onChange={(e) => setScamType(e.target.value)}>
              {drillTypes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {suggestedDrillType && suggestedDrillType !== scamType && (
            <div style={{ fontSize: "0.82rem", color: "var(--amberWarm, #e08c3b)", display: "flex", gap: "0.4rem", alignItems: "center" }}>
              <span>⚠</span>
              <span>
                {selectedMember?.name} has failed {typeLabels[suggestedDrillType] ?? suggestedDrillType.replace(/_/g, " ")} drills before.{" "}
                <button type="button" style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", fontWeight: 700, padding: 0, textDecoration: "underline" }} onClick={() => setScamType(suggestedDrillType)}>
                  Use this type instead
                </button>
              </span>
            </div>
          )}
          {selectedMember && memberStats[selectedMember.id]?.sent > 0 && (() => {
            const s = memberStats[selectedMember.id];
            const pct = Math.round((s.passed / s.sent) * 100);
            return (
              <div style={{ padding: "0.65rem 0.85rem", borderRadius: 10, background: pct >= 70 ? "var(--sageSoft)" : "var(--caution-bg)", fontSize: "0.85rem" }}>
                <strong>{selectedMember.name}</strong> has passed <strong>{s.passed}/{s.sent}</strong> drills ({pct}% pass rate).
                {pct < 50 && " Consider sending more drills to build their confidence."}
                {pct >= 80 && " They are getting good at spotting scams!"}
              </div>
            );
          })()}
          <button
            type="button"
            className="btn btn-primary"
            onClick={send}
            disabled={sending || members.length === 0}
          >
            {sending ? "Sending…" : "Send practice scam"}
          </button>
          {error && <p style={{ color: "var(--scam)", margin: 0, fontWeight: 600 }}>{error}</p>}
          {msg && <p style={{ color: "var(--safe)", margin: 0, fontWeight: 600 }}>{msg}</p>}
        </div>
      </div>

      <h2 style={{ fontSize: "1.2rem" }}>Drill history</h2>
      <div style={{ display: "grid", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {history.length === 0 ? (
          <div className="empty-state card" style={{ padding: "1.5rem" }}>
            <p className="empty-state__text" style={{ margin: 0 }}>No drills sent yet.</p>
          </div>
        ) : (
          history.map((h) => (
            <div key={h.id} className="card" style={{ padding: "0.85rem 1rem", display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
              <span>
                {h.senior_name} · {typeLabels[h.scam_type] ?? h.scam_type.replace(/_/g, " ")}
              </span>
              <span style={{ color: h.response === "passed" ? "var(--safe)" : h.response === "failed" ? "var(--scam)" : "var(--muted)" }}>
                {h.response}
              </span>
            </div>
          ))
        )}
      </div>

      <h2 style={{ fontSize: "1.2rem" }}>Notification log (SMS / email demo)</h2>
      <div style={{ display: "grid", gap: "0.45rem" }}>
        {notifications.map((n, i) => (
          <div key={i} className="chip" style={{ textAlign: "left", padding: "0.6rem" }}>
            <strong>{n.channel.toUpperCase()}:</strong> {n.body}
          </div>
        ))}
      </div>
    </AuthenticatedLayout>
  );
}
