"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Users, Shield, BookOpen } from "lucide-react";
import { AuthShell, AuthCard } from "@/components/AuthShell";
import { Brand } from "@/components/Brand";
import { isOwner, signup } from "@/lib/api";

const PERKS = [
  { icon: Users, title: "Up to 5 family members", text: "Add kids, teens, adults and grandparents — each with their own login." },
  { icon: Shield, title: "Centralised alerts", text: "When anyone scans a scam, you see it instantly on your dashboard." },
  { icon: BookOpen, title: "Free Academy access", text: "Age-banded courses, games and quizzes included for everyone." },
];

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [householdName, setHouseholdName] = useState("My household");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const user = await signup({ email, password, name, household_name: householdName });
      router.replace(isOwner(user) ? "/dashboard" : "/check");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      maxWidth={960}
      lead={
        <>
          <Brand size={48} tagline="Create your household" />
          <h1 className="font-display" style={{ fontSize: "clamp(1.8rem, 3vw, 2.3rem)", margin: "1rem 0 0.5rem", lineHeight: 1.15 }}>
            Start protecting <span className="gradient-text">your whole family</span>
          </h1>
          <p style={{ color: "var(--muted)", fontSize: "1.05rem", marginBottom: "1.5rem" }}>
            One owner account. Up to 5 members. Like Google Family or Apple Family Sharing — but for scams.
          </p>
          <div style={{ display: "grid", gap: "0.7rem" }}>
            {PERKS.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="card" style={{ padding: "0.95rem 1.1rem", display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.9rem", alignItems: "center" }}>
                  <Icon size={28} strokeWidth={1.75} color="var(--rust)" aria-hidden />
                  <div>
                    <strong style={{ fontSize: "0.98rem" }}>{p.title}</strong>
                    <div style={{ color: "var(--muted)", fontSize: "0.88rem" }}>{p.text}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      }
    >
      <AuthCard>
        <form onSubmit={submit} style={{ display: "grid", gap: "0.85rem" }}>
          <div className="eyebrow">Owner account</div>
          <h2 className="font-display" style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.4rem" }}>Sign up</h2>

          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Your name
            <input className="input" type="text" placeholder="e.g. Sarah Chen" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Email
            <input className="input" type="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Password
            <input className="input" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={128} />
          </label>
          <label htmlFor="confirm-password" className="eyebrow" style={{ display: "block", marginBottom: "0.25rem" }}>Confirm password</label>
          <input
            id="confirm-password"
            type="password"
            className="input"
            placeholder="Confirm password"
            required
            minLength={8}
            maxLength={128}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Household name
            <input className="input" type="text" placeholder="e.g. The Chen Family" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} />
          </label>

          {error && <p style={{ color: "var(--scam)", margin: 0, fontWeight: 600 }}>{error}</p>}

          <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: "0.4rem" }} disabled={busy}>
            {busy ? "Creating account…" : "Create owner account →"}
          </button>

          <p style={{ fontSize: "0.8rem", color: "var(--muted)", textAlign: "center", margin: 0 }}>
            No credit card · Free forever
          </p>
        </form>
      </AuthCard>
      <p style={{ marginTop: "1rem", color: "var(--muted)", textAlign: "center", fontSize: "0.92rem" }}>
        Already have an account? <Link href="/">Sign in</Link>
      </p>
    </AuthShell>
  );
}
