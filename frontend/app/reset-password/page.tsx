"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AuthCard, AuthShell } from "@/components/AuthShell";
import { resetPassword } from "@/lib/api";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!token) {
      setError("Missing reset token — open the link from your email again.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const res = await resetPassword(token, password);
      setMsg(res.message || "Password updated. Redirecting…");
      setTimeout(() => router.replace("/"), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
      setBusy(false);
    }
  }

  return (
    <>
      <AuthCard>
        <form onSubmit={submit} style={{ display: "grid", gap: "0.85rem" }}>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 600 }}>
            New password
            <input className="input" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} />
          </label>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Confirm new password
            <input className="input" type="password" placeholder="Type it again" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} maxLength={128} />
          </label>
          {error && <p style={{ color: "var(--scam)", margin: 0, fontWeight: 600 }}>{error}</p>}
          {msg && <p style={{ color: "var(--safe)", margin: 0, fontWeight: 600 }}>✓ {msg}</p>}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy || !token}>
            {busy ? "Saving…" : "Set new password"}
          </button>
        </form>
      </AuthCard>
      <p style={{ marginTop: "1rem" }}>
        <Link href="/" className="warm-auth-back">← Back to sign in</Link>
      </p>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Choose a new password for your GuardianPost account."
      maxWidth={480}
    >
      <Suspense fallback={<div className="loading-state card"><div className="loading-state__spinner" aria-hidden /></div>}>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
