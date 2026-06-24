"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthCard, AuthShell } from "@/components/AuthShell";
import { forgotPassword } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [demoUrl, setDemoUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await forgotPassword(email.trim());
      setMsg(res.message);
      if (res.demo_reset_url) setDemoUrl(res.demo_reset_url);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Enter your email and we'll send reset instructions if the account exists."
      maxWidth={480}
    >
      {process.env.NEXT_PUBLIC_DEMO_MODE === "true" && (
        <div style={{ marginBottom: "0.75rem", padding: "0.75rem 1rem", borderRadius: 10, background: "var(--amberWarm-bg, #fff8ec)", borderLeft: "3px solid var(--amberWarm, #f5a623)", fontSize: "0.88rem" }}>
          <strong>Demo mode:</strong> Emails are not sent. After submitting, the reset link will appear directly on this page.
        </div>
      )}
      <AuthCard>
        <form onSubmit={submit} style={{ display: "grid", gap: "0.75rem" }}>
          <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      </AuthCard>

      {msg && (
        <div className="card" style={{ padding: "1rem", marginTop: "0.75rem" }}>
          <p style={{ margin: 0 }}>{msg}</p>
        </div>
      )}

      {demoUrl && (
        <div className="card" style={{ padding: "1rem", marginTop: "0.75rem", borderLeft: "3px solid var(--rust)" }}>
          <div className="eyebrow">Demo mode</div>
          <p style={{ margin: "0.4rem 0 0.6rem", fontSize: "0.9rem" }}>
            In production this link goes by email. Here it shows up directly for testing:
          </p>
          <Link href={demoUrl} style={{ wordBreak: "break-all", fontSize: "0.85rem" }}>{demoUrl}</Link>
        </div>
      )}

      <p style={{ marginTop: "1rem" }}>
        <Link href="/" className="warm-auth-back">← Back to sign in</Link>
      </p>
    </AuthShell>
  );
}
