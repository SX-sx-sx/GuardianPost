"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, FileUp, History, Languages, Shield, UserCheck } from "lucide-react";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { CheckResultView } from "@/components/VerdictView";
import { fadeUp } from "@/lib/motion";
import {
  DocumentItem,
  me,
  pendingSimulations,
  respondSimulation,
  uploadDocument,
  User,
  isHouseholdUser,
  isOwner,
  isMember,
  askAboutDocument,
  createCalendarEntry,
} from "@/lib/api";

function AddToCalendarButton({ doc }: { doc: DocumentItem }) {
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  if (!doc.due_date) return null;
  return (
    <div className="card" style={{ padding: "0.85rem 1rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
      <div>
        <strong style={{ fontSize: "0.9rem" }}>Due date detected: {doc.due_date}</strong>
        <p style={{ margin: "0.2rem 0 0", fontSize: "0.82rem", color: "var(--muted)" }}>Add this to your safety calendar so you don&apos;t miss it.</p>
      </div>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={added || adding}
        onClick={async () => {
          setAdding(true);
          try {
            await createCalendarEntry({
              title: `${doc.doc_type?.replace(/_/g, " ")} — ${doc.sender ?? ""}`.trim(),
              event_date: doc.due_date!,
              document_id: doc.id,
              kind: "bill",
            });
            setAdded(true);
          } catch { /* non-critical */ }
          finally { setAdding(false); }
        }}
        style={{ fontSize: "0.85rem", flexShrink: 0 }}
      >
        {added ? "Added to calendar ✓" : adding ? "Adding…" : "Add to calendar"}
      </button>
    </div>
  );
}

function FollowUpBox({ docId }: { docId: number }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  async function ask() {
    if (!question.trim() || question.trim().length < 5) return;
    setAsking(true);
    setAnswer("");
    setError("");
    try {
      const a = await askAboutDocument(docId, question.trim());
      setAnswer(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not get an answer. Try again.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="card" style={{ padding: "1.25rem" }}>
      <div className="eyebrow" style={{ marginBottom: "0.5rem" }}>Ask a follow-up question</div>
      <p style={{ margin: "0 0 0.75rem", fontSize: "0.88rem", color: "var(--muted)" }}>Not sure what to do next? Ask about this specific message.</p>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder="e.g. What should I do if I already called them?"
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") ask(); }}
        />
        <button type="button" className="btn btn-primary" onClick={ask} disabled={asking || question.trim().length < 5} style={{ whiteSpace: "nowrap" }}>
          {asking ? "Thinking…" : "Ask"}
        </button>
      </div>
      {error && <p style={{ color: "var(--rust)", marginTop: "0.5rem", fontSize: "0.88rem" }}>{error}</p>}
      {answer && (
        <div style={{ marginTop: "0.85rem", padding: "0.85rem", borderRadius: 12, background: "var(--cream)", fontSize: "0.92rem", lineHeight: 1.6 }}>
          {answer}
        </div>
      )}
    </div>
  );
}

const AGE_BAND_TIPS: Record<string, string> = {
  kids: "A good rule: if a message asks for passwords, money, or personal info — always check with a grown-up first.",
  teens: "Tip: scammers often fake urgency (\"Act now!\") or impersonate brands you trust. When in doubt, scan it here.",
  adults: "Tip: real banks and utilities never ask you to confirm account details by text or email. Paste suspicious messages here.",
  seniors: "Tip: if a caller or message asks you to buy gift cards or wire money urgently, that is always a scam. Use this tool to verify first.",
};

type Stage = "capture" | "checking" | "result";
const MAX_CHARS = 5000;

export default function CheckPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [stage, setStage] = useState<Stage>("capture");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<DocumentItem | null>(null);
  const [drill, setDrill] = useState<{ id: number; message: string } | null>(null);
  const [drillResult, setDrillResult] = useState<{ passed: boolean } | null>(null);
  const [showFirstTip, setShowFirstTip] = useState(false);
  const pendingDrillId = useRef<number | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    me().then(async (u) => {
      if (!u || !isHouseholdUser(u)) router.replace("/");
      else {
        setUser(u);
        if (isMember(u)) {
          const key = `gp_first_check_${u.id}`;
          if (!localStorage.getItem(key)) {
            setShowFirstTip(true);
            localStorage.setItem(key, "1");
          }
        }
        pendingSimulations().then((sims) => {
          if (sims[0]) setDrill({ id: sims[0].id, message: sims[0].message });
        }).catch(() => {});
      }
    });
  }, [router]);

  function onFileChosen(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    if (uploadRef.current) {
      const dt = new DataTransfer();
      dt.items.add(file);
      uploadRef.current.files = dt.files;
    }
    if (cameraRef.current) cameraRef.current.value = "";
  }

  async function onCheck() {
    setError("");
    const file = cameraRef.current?.files?.[0] || uploadRef.current?.files?.[0] || null;
    if (!text.trim() && !file) {
      setError("Add a photo or paste text — bills, texts, emails, and notices all work.");
      return;
    }
    if (text.trim() && !file && text.trim().length < 10) {
      setError("Paste at least a few words — very short text can't be analyzed reliably.");
      return;
    }
    setStage("checking");
    try {
      const doc = await uploadDocument({ text: text.trim() || undefined, file });
      setResult(doc);
      setStage("result");
      const drillId = pendingDrillId.current;
      if (drillId !== null) {
        pendingDrillId.current = null;
        const docTier = doc.assessment?.tier;
        if (docTier === "caution" || docTier === "scam") {
          void respondSimulation(drillId, true);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      // Clear file refs so a retry doesn't accidentally re-submit the original file.
      if (cameraRef.current) cameraRef.current.value = "";
      if (uploadRef.current) uploadRef.current.value = "";
      setFileName("");
      setStage("capture");
    }
  }

  function reset() {
    setText("");
    setFileName("");
    setResult(null);
    setError("");
    setStage("capture");
    pendingDrillId.current = null;
    if (cameraRef.current) cameraRef.current.value = "";
    if (uploadRef.current) uploadRef.current.value = "";
  }

  const tier = result?.assessment?.tier;
  const familyNotified = tier === "caution" || tier === "scam";

  if (!user) return null;

  return (
    <AuthenticatedLayout user={user} userName={user?.name} activePath="/check">
      {showFirstTip && stage === "capture" && user && (
        <div className="card" style={{ padding: "1rem", marginBottom: "1rem", borderLeft: "4px solid var(--trust)", display: "flex", justifyContent: "space-between", gap: "0.75rem", alignItems: "flex-start" }}>
          <div>
            <div className="eyebrow">Quick safety tip for you</div>
            <p style={{ margin: "0.35rem 0 0", fontSize: "0.9rem" }}>
              {AGE_BAND_TIPS[user.age_band ?? ""] ?? AGE_BAND_TIPS.adults}
            </p>
          </div>
          <button type="button" aria-label="Dismiss tip" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", flexShrink: 0, padding: "0.1rem" }} onClick={() => setShowFirstTip(false)}>✕</button>
        </div>
      )}

      {drill && stage === "capture" && (
        <div className="card" style={{ padding: "1rem", marginBottom: "1rem", borderLeft: "4px solid var(--amberWarm)" }}>
          <div className="eyebrow">🎯 Practice drill from your household owner</div>
          <p style={{ margin: "0.35rem 0 0.1rem", fontSize: "0.88rem", color: "var(--text-muted)" }}>
            This is a safe practice message — not a real scam. If this arrived in your inbox, what would you do?
          </p>
          <p className="drill-message">{drill.message}</p>
          <div className="drill-options">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => { pendingDrillId.current = drill.id; setText(drill.message); setDrill(null); }}
            >
              🛡️ Scan it with GuardianPost
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => { await respondSimulation(drill.id, true).catch(() => {}); setDrillResult({ passed: true }); setDrill(null); }}
            >
              🗑️ Delete or ignore it
            </button>
            <button
              type="button"
              className="btn drill-options__risky"
              onClick={async () => { await respondSimulation(drill.id, false).catch(() => {}); setDrillResult({ passed: false }); setDrill(null); }}
            >
              ↩️ Reply, click, or pay
            </button>
          </div>
        </div>
      )}

      {drillResult && stage === "capture" && (
        <div
          className="card"
          style={{
            padding: "1rem 1.1rem",
            marginBottom: "1rem",
            borderLeft: `4px solid ${drillResult.passed ? "var(--sage)" : "var(--rust)"}`,
            background: drillResult.passed ? "var(--sageSoft)" : "var(--scam-bg)",
          }}
        >
          <strong style={{ display: "block", marginBottom: "0.25rem" }}>
            {drillResult.passed ? "✓ Nice — that's the safe move" : "⚠️ That would have been risky"}
          </strong>
          <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-muted)" }}>
            {drillResult.passed
              ? "Deleting, ignoring, or checking a suspicious message first is exactly right. This was a practice drill — no harm done."
              : "Replying, clicking links, or paying is how scams succeed. This was just a practice drill, so you're safe — but with a real scam this could have cost you. When unsure, scan it here or delete it."}
          </p>
          <button type="button" className="btn btn-secondary" style={{ marginTop: "0.75rem", fontSize: "0.85rem" }} onClick={() => setDrillResult(null)}>
            Got it
          </button>
        </div>
      )}

      <div className="check-lab-grid">
        <section>
          <AnimatePresence mode="wait">
            {stage === "capture" && (
              <motion.div key="capture" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card" style={{ padding: "1.5rem" }}>
                <h1 className="font-display" style={{ margin: "0 0 0.35rem", fontSize: "clamp(1.75rem, 3vw, 2.25rem)" }}>New Scan</h1>
                <p style={{ color: "var(--muted)", margin: "0 0 1.25rem" }}>
                  Paste a message, upload a screenshot, or take a photo of any suspicious text.
                </p>

                <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFileChosen(e.target.files?.[0])} />
                <input ref={uploadRef} type="file" accept="image/*,.jpg,.jpeg,.png,.webp,.pdf" hidden onChange={(e) => onFileChosen(e.target.files?.[0])} />

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1rem" }}>
                  <button type="button" className="capture-tile" onClick={() => cameraRef.current?.click()}>
                    <Camera size={28} color="var(--rust)" aria-hidden />
                    <strong>Take a photo</strong>
                  </button>
                  <button type="button" className="capture-tile" onClick={() => uploadRef.current?.click()}>
                    <FileUp size={28} color="var(--trust)" aria-hidden />
                    <strong>Upload image or PDF</strong>
                    {fileName && <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>{fileName}</span>}
                  </button>
                </div>

                <label htmlFor="scan-text" className="eyebrow" style={{ display: "block", marginBottom: "0.5rem" }}>Paste message</label>
                <textarea
                  id="scan-text"
                  className="input"
                  style={{ minHeight: 180, resize: "vertical", borderRadius: 24 }}
                  placeholder="Paste message content or email text here…"
                  value={text}
                  maxLength={MAX_CHARS}
                  onChange={(e) => { setText(e.target.value.slice(0, MAX_CHARS)); pendingDrillId.current = null; }}
                />
                <div className="char-count">{text.length}/{MAX_CHARS}</div>

                {error && <p style={{ color: "var(--rust)", marginTop: "0.75rem", fontWeight: 650 }}>{error}</p>}

                <button type="button" className="btn btn-primary btn-block" style={{ marginTop: "1rem", gap: "0.5rem", fontSize: "1.15rem" }} onClick={onCheck}>
                  <Shield size={22} aria-hidden />
                  Analyze this
                </button>
              </motion.div>
            )}

            {stage === "checking" && (
              <motion.div key="checking" initial={false} animate={{ opacity: 1 }} className="loading-state card">
                <div className="loading-state__spinner" />
                <p style={{ fontWeight: 700, margin: 0 }}>Analyzing for scam patterns…</p>
                <p style={{ color: "var(--muted)", margin: 0, textAlign: "center" }}>
                  Running scam signal checks. This usually takes under 30 seconds.
                </p>
              </motion.div>
            )}

            {stage === "result" && (
              <motion.div key="result" initial={false} animate={{ opacity: 1 }} style={{ display: "grid", gap: "1rem" }}>
                {result?.assessment ? (
                  <>
                    <CheckResultView
                      result={result.assessment}
                      similar={result.similar}
                      large
                      messageText={result.redacted_text}
                      redactedPii={result.redacted_pii}
                    />
                    {familyNotified && !isOwner(user) && (
                      <motion.div variants={fadeUp} initial={false} animate="show" className="card" style={{ padding: "1rem", borderLeft: "4px solid var(--rust)" }}>
                        <strong>Added to your household owner&apos;s dashboard.</strong> They will see this check in their alerts.
                      </motion.div>
                    )}
                    {familyNotified && isOwner(user) && (
                      <motion.div variants={fadeUp} initial={false} animate="show" className="card" style={{ padding: "1rem", borderLeft: "4px solid var(--rust)" }}>
                        <strong>Flagged scan.</strong> This check was added to your household activity feed and alerts.
                      </motion.div>
                    )}
                    {result?.id && result?.assessment && <FollowUpBox docId={result.id} />}
                    {result.due_date && (
                      <AddToCalendarButton doc={result} />
                    )}
                  </>
                ) : (
                  <div className="card" style={{ padding: "1.25rem", textAlign: "center" }}>
                    <p style={{ color: "var(--muted)", margin: "0 0 1rem" }}>Analysis complete — no detailed result available.</p>
                  </div>
                )}
                <button type="button" className="btn btn-primary btn-block" onClick={reset}>Scan something else</button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {stage === "capture" && (
          <aside style={{ display: "grid", gap: "1rem" }}>
            <div className="card" style={{ padding: "1.25rem" }}>
              <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>How it works</div>
              <div style={{ display: "grid", gap: "1rem" }}>
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <Languages size={22} color="var(--rust)" style={{ flexShrink: 0 }} aria-hidden />
                  <div>
                    <strong>Linguistic analysis</strong>
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.9rem", color: "var(--muted)" }}>Tone, urgency, and fraud language patterns.</p>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <UserCheck size={22} color="var(--trust)" style={{ flexShrink: 0 }} aria-hidden />
                  <div>
                    <strong>Sender verification</strong>
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.9rem", color: "var(--muted)" }}>Compared against known scam signal databases.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="card" style={{ padding: "1.25rem" }}>
              <div className="eyebrow" style={{ marginBottom: "0.75rem" }}>Your scan history</div>
              <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: "0 0 0.85rem" }}>
                Every scan is saved with signals and verdicts. Review, filter, and share past checks anytime.
              </p>
              <Link href="/history" className="btn btn-secondary btn-block" style={{ gap: "0.45rem" }}>
                <History size={18} aria-hidden />
                View all checks
              </Link>
            </div>
          </aside>
        )}
      </div>
    </AuthenticatedLayout>
  );
}
