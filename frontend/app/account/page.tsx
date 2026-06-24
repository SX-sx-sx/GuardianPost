"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { WarmPageHeader } from "@/components/WarmPageHeader";
import {
  HouseholdMember,
  changeMyPassword,
  createHouseholdMember,
  deleteHouseholdMember,
  isOwner,
  listHouseholdMembers,
  me,
  resetMemberPassword,
  User,
} from "@/lib/api";

const AGE_BANDS = ["kids", "teens", "adults", "seniors"];

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [form, setForm] = useState({ name: "", email: "", password: "", age_band: "adults" });
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [resetId, setResetId] = useState<number | null>(null);
  const [newPass, setNewPass] = useState("");
  const [changePw, setChangePw] = useState({ current: "", next: "", confirm: "" });
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [newMemberCreds, setNewMemberCreds] = useState<{ name: string; email: string; password: string } | null>(null);
  const [showCredsPassword, setShowCredsPassword] = useState(false);
  const [resetCreds, setResetCreds] = useState<{ name: string; email: string; password: string } | null>(null);
  const [showResetPwd, setShowResetPwd] = useState(false);

  useEffect(() => {
    me().then((u) => {
      if (!u) router.replace("/");
      else if (!isOwner(u)) router.replace("/check");
      else {
        setUser(u);
        listHouseholdMembers().then(setMembers);
      }
    });
  }, [router]);

  function clearMsgs() { setSuccessMsg(""); setErrorMsg(""); }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    clearMsgs();
    try {
      await createHouseholdMember(form);
      setNewMemberCreds({ name: form.name, email: form.email, password: form.password });
      setForm({ name: "", email: "", password: "", age_band: "adults" });
      setMembers(await listHouseholdMembers());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not add member");
    }
  }

  async function remove(id: number) {
    setConfirmRemoveId(null);
    setRemovingId(id);
    try {
      await deleteHouseholdMember(id);
      setMembers(await listHouseholdMembers());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove member");
    } finally {
      setRemovingId(null);
    }
  }

  async function doReset(id: number) {
    clearMsgs();
    const selectedMember = members.find((m) => m.id === id);
    const newResetPwd = newPass;
    try {
      await resetMemberPassword(id, newResetPwd);
      if (selectedMember) {
        setResetCreds({ name: selectedMember.name, email: selectedMember.email, password: newResetPwd });
      }
      setSuccessMsg("Password reset.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not reset password");
    } finally {
      setResetId(null);
      setNewPass("");
    }
  }

  async function doChangeMyPassword(e: React.FormEvent) {
    e.preventDefault();
    clearMsgs();
    if (changePw.next !== changePw.confirm) {
      setErrorMsg("New passwords don't match — please re-enter them.");
      return;
    }
    try {
      await changeMyPassword(changePw.current, changePw.next);
      setChangePw({ current: "", next: "", confirm: "" });
      setChangePwOpen(false);
      setSuccessMsg("Your password has been updated.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update password");
    }
  }

  if (!user) return null;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user.name}
      navVariant="owner"
      activePath="/account"
      header={
        <WarmPageHeader
          eyebrow="Your household"
          title="Account & family"
          subtitle="Manage up to 5 family member accounts — add new logins, reset passwords, or remove access."
        />
      }
    >

      <div className="card" style={{ padding: "1.1rem 1.2rem", marginBottom: "1.1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <div className="eyebrow">Owner</div>
            <p style={{ margin: "0.35rem 0 0" }}>
              <strong>{user.name}</strong>
              <span style={{ color: "var(--muted)" }}> · {user.email}</span>
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
            <span className="trust-pill" style={{ background: "var(--sageSoft)", color: "var(--sage)", borderColor: "transparent" }}>
              Owner · full access
            </span>
            <button type="button" className="btn btn-secondary" style={{ minHeight: 36, fontSize: "0.85rem" }} onClick={() => setChangePwOpen((v) => !v)}>
              {changePwOpen ? "Cancel" : "Change my password"}
            </button>
          </div>
        </div>
        {changePwOpen && (
          <form onSubmit={doChangeMyPassword} style={{ marginTop: "0.9rem", display: "grid", gap: "0.6rem" }}>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <input className="input" type="password" placeholder="Current password" value={changePw.current} onChange={(e) => setChangePw((p) => ({ ...p, current: e.target.value }))} required maxLength={128} style={{ flex: 1, minWidth: 160 }} />
              <input className="input" type="password" placeholder="New password (8+ chars)" value={changePw.next} onChange={(e) => setChangePw((p) => ({ ...p, next: e.target.value }))} required minLength={8} maxLength={128} style={{ flex: 1, minWidth: 160 }} />
              <input className="input" type="password" placeholder="Confirm new password" value={changePw.confirm} onChange={(e) => setChangePw((p) => ({ ...p, confirm: e.target.value }))} required minLength={8} maxLength={128} style={{ flex: 1, minWidth: 160 }} />
              <button type="submit" className="btn btn-primary" disabled={changePw.current.length < 1 || changePw.next.length < 8 || changePw.next !== changePw.confirm}>Save</button>
            </div>
          </form>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.65rem" }}>
        <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Family members</h2>
        <span style={{ color: "var(--muted)", fontSize: "0.88rem", fontWeight: 600 }}>
          {members.length}/5 slots used
        </span>
      </div>

      <div style={{ display: "grid", gap: "0.7rem" }}>
        {members.map((m) => (
          <div key={m.id} className="card" style={{ padding: "1.1rem 1.2rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{m.name}</strong>
                <span style={{ color: "var(--muted)" }}> · {m.email}</span>
                <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "0.2rem" }}>
                  <span className="chip" style={{ fontSize: "0.72rem", padding: "0.18rem 0.55rem" }}>{m.age_band}</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 36, fontSize: "0.85rem" }} onClick={() => setResetId(resetId === m.id ? null : m.id)}>
                  {resetId === m.id ? "Cancel" : "Reset password"}
                </button>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 36, fontSize: "0.85rem", color: "var(--scam)" }} onClick={() => setConfirmRemoveId(m.id)} disabled={removingId === m.id}>
                  {removingId === m.id ? "Removing…" : "Remove"}
                </button>
              </div>
            </div>
            {resetId === m.id && (
              <form style={{ width: "100%", display: "flex", gap: "0.5rem", marginTop: "0.75rem" }} onSubmit={(e) => { e.preventDefault(); void doReset(m.id); }}>
                <input className="input" type="password" placeholder="New password (8+ chars)" value={newPass} onChange={(e) => setNewPass(e.target.value)} minLength={8} maxLength={128} required />
                <button type="submit" className="btn btn-primary" disabled={newPass.length < 8}>Save</button>
              </form>
            )}
            {confirmRemoveId === m.id && (
              <div className="card" style={{ width: "100%", marginTop: "0.75rem", padding: "0.85rem", background: "var(--scam-bg)", borderLeft: "4px solid var(--scam)" }}>
                <p style={{ margin: "0 0 0.6rem", fontWeight: 650 }}>Remove {m.name}? They will lose access to this household.</p>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button type="button" className="btn btn-primary" style={{ background: "var(--scam)" }} onClick={() => remove(m.id)}>Yes, remove</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setConfirmRemoveId(null)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {resetCreds && (
        <div className="card" style={{ padding: "1.25rem", borderLeft: "4px solid var(--trust)", marginBottom: "1rem" }}>
          <div className="eyebrow" style={{ marginBottom: "0.5rem" }}>Password reset — share these credentials</div>
          <p style={{ margin: "0 0 0.5rem", fontSize: "0.88rem" }}><strong>Name:</strong> {resetCreds.name}</p>
          <p style={{ margin: "0 0 0.5rem", fontSize: "0.88rem" }}><strong>Email:</strong> {resetCreds.email}</p>
          <p style={{ margin: "0 0 0.75rem", fontSize: "0.88rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <strong>New password:</strong>
            <span style={{ fontFamily: "monospace" }}>{showResetPwd ? resetCreds.password : "••••••••"}</span>
            <button type="button" className="btn btn-secondary" style={{ padding: "0.15rem 0.5rem", fontSize: "0.78rem" }} onClick={() => setShowResetPwd(v => !v)}>
              {showResetPwd ? "Hide" : "Show"}
            </button>
          </p>
          <p style={{ margin: "0 0 0.75rem", fontSize: "0.82rem", color: "var(--muted)" }}>Share this with {resetCreds.name} — they can change it after signing in.</p>
          <button type="button" className="btn btn-secondary" onClick={() => { setResetCreds(null); setShowResetPwd(false); }}>Dismiss</button>
        </div>
      )}

      {members.length < 5 ? (
        <form onSubmit={addMember} className="card" style={{ padding: "1.4rem", marginTop: "1.1rem", display: "grid", gap: "0.75rem" }}>
          <div className="eyebrow">Add a family member</div>
          <h3 style={{ margin: "0.2rem 0 0.3rem", fontSize: "1.1rem" }}>Create a new login</h3>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Display name
            <input className="input" placeholder="e.g. Margaret" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Email (their sign-in)
            <input className="input" type="email" placeholder="them@email.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </label>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Password
            <input className="input" type="password" placeholder="At least 8 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} maxLength={128} aria-describedby="pw-hint" />
            <span id="pw-hint" style={{ fontWeight: 400, color: "var(--muted)", fontSize: "0.78rem" }}>Share this with the member — they can change it after first sign-in.</span>
          </label>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.85rem", fontWeight: 600 }}>
            Age band (tailors learn-tab content)
            <select className="input" value={form.age_band} onChange={(e) => setForm({ ...form, age_band: e.target.value })}>
              {AGE_BANDS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <button type="submit" className="btn btn-primary">Create member account</button>
        </form>
      ) : (
        <div className="empty-state card" style={{ marginTop: "1.1rem" }}>
          <p className="empty-state__text">You&apos;ve reached the 5-member limit. Remove a member to add a new one.</p>
        </div>
      )}
      {newMemberCreds && (
        <div className="card" style={{ marginTop: "1.1rem", padding: "1.25rem", borderLeft: "4px solid var(--safe)" }}>
          <div className="eyebrow" style={{ marginBottom: "0.4rem" }}>Member account created</div>
          <p style={{ margin: "0 0 0.5rem" }}>Share these sign-in details with <strong>{newMemberCreds.name}</strong>. This is the only time the password is shown.</p>
          <div style={{ display: "grid", gap: "0.3rem", fontFamily: "monospace", fontSize: "0.92rem", background: "var(--surface)", padding: "0.75rem", borderRadius: 8 }}>
            <span><strong>Email:</strong> {newMemberCreds.email}</span>
            <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <strong>Password:</strong>
              {showCredsPassword ? newMemberCreds.password : "••••••••"}
              <button type="button" className="btn btn-secondary" style={{ minHeight: 28, fontSize: "0.78rem", padding: "0.2rem 0.55rem" }} onClick={() => setShowCredsPassword((v) => !v)}>
                {showCredsPassword ? "Hide" : "Show"}
              </button>
            </span>
          </div>
          <button type="button" className="btn btn-secondary" style={{ marginTop: "0.75rem" }} onClick={() => { setNewMemberCreds(null); setShowCredsPassword(false); }}>Dismiss</button>
        </div>
      )}
      {successMsg && (
        <p style={{ marginTop: "1rem", padding: "0.8rem 1rem", borderRadius: 10, background: "var(--sageSoft)", color: "var(--sage)", fontWeight: 600 }}>
          {successMsg}
        </p>
      )}
      {errorMsg && (
        <p style={{ marginTop: "1rem", padding: "0.8rem 1rem", borderRadius: 10, background: "var(--scam-bg)", color: "var(--scam)", fontWeight: 600 }}>
          {errorMsg}
        </p>
      )}
    </AuthenticatedLayout>
  );
}
