"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronRight,
  Lock,
  Mail,
  Search,
  Shield,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import { WarmTopNav } from "@/components/WarmTopNav";
import { CheckResultView } from "@/components/VerdictView";
import { guestCheck, isOwner, login, me, CheckResult } from "@/lib/api";
import { fadeUp, popIn, slideInLeft, slideInRight, staggerContainer, tap } from "@/lib/motion";

const TRUST_PILLS = [
  { icon: Shield, label: "Bank-level security" },
  { icon: Users, label: "Family shared" },
  { icon: Zap, label: "Instant analysis" },
  { icon: Lock, label: "100% private" },
];

const MOMENTS = [
  {
    who: "Grandparent",
    title: "A caller says Medicare will cancel coverage",
    story:
      "Margaret pastes the voicemail transcript. GuardianPost flags pressure tactics and gift-card language — not a government notice.",
    outcome: "Caution",
    outcomeClass: "caution",
    icon: Bell,
    accent: "rust",
  },
  {
    who: "Teen",
    title: "“Free Robux if you click this link”",
    story:
      "Ethan screenshots the DM before replying. The scan catches urgency and impersonation; Academy drills reinforce what to ignore.",
    outcome: "Likely scam",
    outcomeClass: "scam",
    icon: Zap,
    accent: "amber",
  },
  {
    who: "Household owner",
    title: "A utility bill that might be real — or might not",
    story:
      "Sarah uploads a scanned bill. She gets line items, a due date, and plain language on whether it looks legitimate — then shares the summary with family.",
    outcome: "Looks safe",
    outcomeClass: "safe",
    icon: Users,
    accent: "sage",
  },
  {
    who: "Adult",
    title: "“Your package shipped — track it in the app”",
    story:
      "David pastes a delivery text he wasn't sure about. GuardianPost finds no scam signals and confirms it looks safe — so he can relax instead of worrying.",
    outcome: "Looks safe",
    outcomeClass: "safe",
    icon: Shield,
    accent: "sage",
  },
  {
    who: "Adult",
    title: "“Your bank account is locked — verify now”",
    story:
      "A text urges David to confirm his password at a look-alike link. GuardianPost flags the lockout pressure and credential request and tells him to open his real bank app instead.",
    outcome: "Likely scam",
    outcomeClass: "scam",
    icon: Lock,
    accent: "rust",
  },
  {
    who: "Senior",
    title: "A caller claims a grandchild is in jail",
    story:
      "Margaret hears a panicked voice asking for secret bail money. GuardianPost recognizes the emergency-and-secrecy pattern and reminds her to hang up and call family on a known number.",
    outcome: "Likely scam",
    outcomeClass: "scam",
    icon: Bell,
    accent: "amber",
  },
] as const;

const FIT_POINTS = [
  "Worry about parents, kids, or grandparents clicking scam links",
  "Get bills, texts, or emails you cannot tell are real",
  "Want one calm place to scan, learn, and share results",
  "Are tired of everyone guessing alone without a shared picture",
];

const STEPS = [
  {
    n: "01",
    icon: Camera,
    title: "Capture & send",
    text: "Snap a photo or paste suspicious text from bills, SMS, or email.",
    accent: "rust",
  },
  {
    n: "02",
    icon: Sparkles,
    title: "Expert analysis",
    text: "Rules engine flags 9 scam signals instantly; optional AI rewrites the explanation for clarity.",
    accent: "amber",
  },
  {
    n: "03",
    icon: Shield,
    title: "Clear guidance",
    text: "Get a simple Safe, Caution, or Scam rating with next steps.",
    accent: "sage",
  },
] as const;

const FAQS = [
  {
    q: "What's the difference between a guest scan and signing in?",
    a: "Guest scan on the home page gives you an instant verdict with no account. Signing in saves every scan to your history, unlocks the Academy, and connects your household.",
  },
  {
    q: "Can the household owner scan messages too?",
    a: "Yes. Owners use the same Security Lab as members — plus the household dashboard, trends, drills, and member admin.",
  },
  {
    q: "How much does GuardianPost cost?",
    a: "The demo is free to try. There is no credit card required for guest scans or signup in this build.",
  },
  {
    q: "Can I add more family members later?",
    a: "Yes. Household owners can add up to five members from the account page and reset passwords anytime.",
  },
  {
    q: "What happens when something is flagged as a scam?",
    a: "You get a clear verdict, action steps, and — for members — the household owner receives an alert on their dashboard.",
  },
];

export default function HomePage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [busy, setBusy] = useState(false);
  const [guestText, setGuestText] = useState("");
  const [guestError, setGuestError] = useState("");
  const [guestResult, setGuestResult] = useState<CheckResult | null>(null);
  const [guestBusy, setGuestBusy] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [newsEmail, setNewsEmail] = useState("");
  const [newsMsg, setNewsMsg] = useState("");

  const GUEST_MIN_CHARS = 10;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("session_expired") === "1") {
      setLoginError("Your session expired. Please sign in again.");
    }
    me().then((u) => {
      if (u) router.replace(isOwner(u) ? "/dashboard" : "/check");
    });
  }, [router]);

  async function tryGuest() {
    const text = guestText.trim();
    setGuestError("");
    setLoginError("");
    setGuestResult(null);
    if (text.length < GUEST_MIN_CHARS) {
      setGuestError("Please paste at least a few words to scan.");
      return;
    }
    setGuestBusy(true);
    try {
      setGuestResult(await guestCheck(text));
    } catch (e) {
      setGuestError(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setGuestBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setGuestError("");
    setBusy(true);
    try {
      const user = await login(email.trim(), password);
      router.replace(isOwner(user) ? "/dashboard" : "/check");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Login failed");
      setBusy(false);
    }
  }

  const pillFloat = (i: number) =>
    reduceMotion
      ? {}
      : {
          animate: { y: [0, -4, 0] },
          transition: { duration: 3.2 + i * 0.4, repeat: Infinity, ease: "easeInOut" as const, delay: i * 0.15 },
        };

  // Close the guest-result modal on Escape, and lock background scroll while open.
  useEffect(() => {
    if (!guestResult) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setGuestResult(null); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [guestResult]);

  return (
    <main className="landing">
      <AnimatePresence>
        {guestResult && (
          <motion.div
            className="scan-modal__backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setGuestResult(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Scan result"
          >
            <motion.div
              className="scan-modal glass glass-strong"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="scan-modal__close"
                onClick={() => setGuestResult(null)}
                aria-label="Close scan result"
              >
                <X size={20} />
              </button>
              <CheckResultView result={guestResult} privacyNote={guestResult.privacy_note} messageText={guestText} />
              <div className="scan-modal__cta" style={{ background: guestResult.tier === "safe" ? "var(--sageSoft)" : guestResult.tier === "caution" ? "var(--caution-bg)" : "var(--scam-bg)", borderLeft: `4px solid ${guestResult.tier === "safe" ? "var(--sage)" : guestResult.tier === "caution" ? "var(--caution)" : "var(--rust)"}` }}>
                <p style={{ margin: 0, fontWeight: 650, fontSize: "0.93rem" }}>
                  {guestResult.tier === "safe"
                    ? "Checked this one — protect your family too"
                    : guestResult.tier === "caution"
                    ? "Worth watching out for — your family deserves this protection"
                    : "Keep your family safe from this kind of scam"}
                </p>
                <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--muted)" }}>
                  {guestResult.tier === "safe"
                    ? "Create a free household account to save history, share results, and run family drills."
                    : "Sign up free to save this result, alert family members, and track future scans."}
                </p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <Link href="/signup" className="btn btn-primary" style={{ fontSize: "0.88rem" }}>Create free account</Link>
                  <button type="button" className="btn btn-secondary" style={{ fontSize: "0.88rem" }} onClick={() => { setGuestResult(null); const el = document.querySelector<HTMLInputElement>(".landing-card input[type=email]"); el?.focus(); }}>Sign in</button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="landing__bg" aria-hidden />
      <div className="landing__orb landing__orb--rust" aria-hidden />
      <div className="landing__orb landing__orb--sage" aria-hidden />

      <div className="landing-shell">
        <WarmTopNav variant="public" activePath="/" />

        <div className="landing-hero-grid">
          <motion.section
            className="landing-hero"
            variants={staggerContainer}
            initial="hidden"
            animate="show"
          >
            <motion.div variants={slideInLeft} className="eyebrow">
              Protection for every age
            </motion.div>
            <motion.h1 variants={slideInLeft} className="landing-hero__title">
              Bills, messages &amp; scams — explained for your whole family.
            </motion.h1>
            <motion.p variants={slideInLeft} className="landing-hero__lead">
              From a sketchy text to a bill you cannot decode — scan it for a plain-English verdict, build skills in the Academy, and loop in family when it matters.
            </motion.p>
            <motion.div variants={fadeUp} className="landing-hero__pills">
              {TRUST_PILLS.map(({ icon: Icon, label }, i) => (
                <motion.span
                  key={label}
                  className="landing-hero__pill"
                  whileHover={reduceMotion ? undefined : { scale: 1.04, y: -2 }}
                  {...pillFloat(i)}
                >
                  <Icon size={13} strokeWidth={2.25} aria-hidden />
                  {label}
                </motion.span>
              ))}
            </motion.div>
          </motion.section>

          <motion.div
            className="landing-actions"
            variants={staggerContainer}
            initial="hidden"
            animate="show"
          >
            <motion.div
              id="quick-scan"
              variants={slideInRight}
              className="landing-card"
              whileHover={reduceMotion ? undefined : { y: -3 }}
            >
              <div className="eyebrow">Quick scan</div>
              <div className="landing-card__row">
                <Search size={16} aria-hidden />
                <span>Paste any suspicious message</span>
              </div>
              <textarea
                className="input"
                placeholder="Message, bill text, or email…"
                value={guestText}
                onChange={(e) => {
                  setGuestText(e.target.value);
                  if (guestError) setGuestError("");
                }}
                aria-invalid={!!guestError}
                aria-describedby={guestError ? "guest-scan-error" : "guest-scan-hint"}
              />
              <p id="guest-scan-hint" style={{ margin: 0, fontSize: "0.78rem", color: "var(--muted)" }}>
                Personal details are removed before any AI processing. Your text is not stored.
              </p>
              {guestError && (
                <p id="guest-scan-error" style={{ color: "var(--rust)", margin: 0, fontWeight: 600, fontSize: "0.8rem" }}>
                  {guestError}
                </p>
              )}
              <motion.button
                type="button"
                className="btn btn-primary btn-block"
                disabled={guestBusy || !guestText.trim()}
                onClick={tryGuest}
                whileTap={tap}
                animate={guestBusy && !reduceMotion ? { opacity: [1, 0.85, 1] } : undefined}
                transition={{ duration: 1.2, repeat: guestBusy ? Infinity : 0 }}
                style={{ gap: "0.45rem" }}
              >
                {guestBusy ? "Analyzing…" : "Analyze for threats"}
                <ArrowRight size={17} aria-hidden />
              </motion.button>
              <p className="landing-card__hint">No account · Results in seconds</p>
            </motion.div>

            <motion.div variants={popIn} className="landing-card" whileHover={reduceMotion ? undefined : { y: -3 }}>
              <div className="eyebrow">Welcome back</div>
              <h2 className="landing-card__title font-display">Sign in to your household</h2>
              <form onSubmit={submit} style={{ display: "grid", gap: "0.4rem" }}>
                <input
                  className="input"
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <input
                  className="input"
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  maxLength={128}
                />
                {loginError && (
                  <p style={{ color: "var(--rust)", margin: 0, fontWeight: 600, fontSize: "0.8rem" }}>{loginError}</p>
                )}
                <motion.button type="submit" className="btn btn-secondary btn-block" disabled={busy} whileTap={tap}>
                  {busy ? "Signing in…" : "Sign in"}
                </motion.button>
              </form>
              {process.env.NEXT_PUBLIC_DEMO_MODE === "true" && (
                <div className="landing-demo-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setEmail("sarah@demo.guardianpost");
                      setPassword("1234");
                    }}
                  >
                    Sarah · demo
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setEmail("margaret@demo.guardianpost");
                      setPassword("0000");
                    }}
                  >
                    Margaret · demo
                  </button>
                </div>
              )}
              <p className="landing-card__links">
                <Link href="/forgot-password">Forgot password?</Link>
                {" · "}
                <Link href="/signup">Create an account</Link>
              </p>
            </motion.div>
          </motion.div>
        </div>

        <motion.section
          id="moments"
          className="landing-moments"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-40px" }}
        >
          <motion.div variants={fadeUp} className="landing-moments__header">
            <div className="eyebrow">Real household moments</div>
            <h2 className="landing-moments__title font-display">
              Not another menu — here is what GuardianPost actually does.
            </h2>
            <p className="landing-moments__lead">
              One app for the message that worried someone today, the lesson that sticks tomorrow, and the alert the owner needs tonight.
            </p>
          </motion.div>
          <div className="landing-moments__grid">
            {MOMENTS.map((moment) => {
              const Icon = moment.icon;
              return (
                <motion.article
                  key={moment.title}
                  variants={popIn}
                  className={`landing-moment landing-moment--${moment.accent}`}
                >
                  <div className="landing-moment__top">
                    <span className="landing-moment__who">{moment.who}</span>
                    <span className={`landing-moment__verdict landing-moment__verdict--${moment.outcomeClass}`}>
                      {moment.outcome}
                    </span>
                  </div>
                  <div className="landing-moment__icon" aria-hidden>
                    <Icon size={20} strokeWidth={2} />
                  </div>
                  <h3 className="landing-moment__title font-display">{moment.title}</h3>
                  <p className="landing-moment__story">{moment.story}</p>
                </motion.article>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          id="fit"
          className="landing-fit"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
        >
          <div className="landing-fit__inner">
            <div className="eyebrow">Ready to level up?</div>
            <h2 className="landing-fit__title font-display">Is GuardianPost right for your family?</h2>
            <p className="landing-fit__lead">We built GuardianPost for households who:</p>
            <ul className="landing-fit__list">
              {FIT_POINTS.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <div className="landing-fit__actions">
              <Link href="/signup" className="btn btn-primary">
                Get started
              </Link>
            </div>
          </div>
        </motion.section>

        <motion.section
          className="landing-steps-block"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-40px" }}
        >
          <motion.div variants={fadeUp} className="landing-steps__header">
            <div className="eyebrow">How it works</div>
            <h2 className="landing-steps__title">Three steps to whole-family protection</h2>
          </motion.div>

          <div className="landing-steps">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <div key={step.n} className="landing-steps__item">
                  <motion.article
                    variants={popIn}
                    className={`landing-step landing-step--${step.accent}`}
                    whileHover={reduceMotion ? undefined : { y: -5, transition: { duration: 0.22 } }}
                  >
                    <div className="landing-step__shine" aria-hidden />
                    <div className="landing-step__icon-ring">
                      <div className="landing-step__icon">
                        <Icon size={22} strokeWidth={1.75} aria-hidden />
                      </div>
                    </div>
                    <span className="landing-step__badge">Step {step.n}</span>
                    <h3 className="landing-step__title font-display">{step.title}</h3>
                    <p className="landing-step__text">{step.text}</p>
                  </motion.article>
                  {i < STEPS.length - 1 && (
                    <div className="landing-steps__connector" aria-hidden>
                      <ChevronRight size={20} strokeWidth={2.5} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          id="faq"
          className="landing-faq"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
        >
          <div className="landing-faq__header">
            <div className="eyebrow">FAQs</div>
            <h2 className="landing-faq__title font-display">Got questions?</h2>
          </div>
          <div className="landing-faq__list">
            {FAQS.map((item, i) => {
              const open = openFaq === i;
              return (
                <div key={item.q} className={`landing-faq__item${open ? " is-open" : ""}`}>
                  <button
                    type="button"
                    className="landing-faq__question"
                    aria-expanded={open}
                    onClick={() => setOpenFaq(open ? null : i)}
                  >
                    <span>{item.q}</span>
                    <ChevronDown size={20} className="landing-faq__chevron" aria-hidden />
                  </button>
                  {open && <div className="landing-faq__answer">{item.a}</div>}
                </div>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          className="landing-newsletter"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
        >
          <div className="landing-newsletter__copy">
            <h2 className="font-display">Never fall for a scam again.</h2>
            <p>Weekly alerts and plain-language safety tips for your household.</p>
          </div>
          <div className="landing-newsletter__form">
            <input
              className="input"
              type="email"
              placeholder="your@email.com"
              value={newsEmail}
              onChange={(e) => { setNewsEmail(e.target.value); setNewsMsg(""); }}
              aria-label="Email for newsletter"
            />
            <motion.button
              type="button"
              className="btn"
              whileTap={tap}
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
              onClick={() => {
                if (!newsEmail.trim()) return;
                setNewsMsg("Newsletter coming soon — check back soon!");
                setNewsEmail("");
              }}
            >
              <Mail size={14} aria-hidden />
              Join
            </motion.button>
          </div>
          {newsMsg && (
            <p style={{ margin: "0.5rem 0 0", fontSize: "0.88rem", color: newsMsg.includes("soon") ? "var(--muted)" : "var(--rust)", fontWeight: 600 }}>
              {newsMsg}
            </p>
          )}
        </motion.section>

        <footer className="landing-footer">
          <div className="landing-footer__links">
            <Link href="/learn"><BookOpen size={14} aria-hidden /> Academy</Link>
            <Link href="#faq">FAQs</Link>
          </div>
          Developed for <strong>AI in Action</strong> · GuardianPost
        </footer>
      </div>
    </main>
  );
}
