# GuardianPost — Feature Guide

**GuardianPost** is a family protection hub for **every age** — kids, teens, adults, and seniors. It scans bills, messages, and scams; educates with courses and games; coordinates households; and surfaces AI risk analysis for owners and members.

**Tagline:** *Bills, messages & scams — explained for your whole family.*

---

## Product pillars

| Pillar | Summary |
|--------|---------|
| **Scan** | Photo, upload, or paste → rules-based verdict + action steps (`/check` route) |
| **Academy** | Age-banded courses, elaborate lessons, games (incl. **Scam or Safe?** triage + **Quiz Challenge**), **Study deck** flashcards (static + AI) |
| **Household** | Owner + up to 5 members, aggregated metrics, events, **shared calendar** |
| **Analysis** | Per-account and household AI risk profiles, **TTL-cached + background-refreshed** |
| **Alerts / Inbox** | Owner notified when members hit caution/scam tiers; inbox with archive / clear |

---

## User roles & pages

Modeled after **Google Family Link / Apple Family Sharing**: the household owner is a **full user** (scan, history, calendar, Academy, analysis) **plus** admin tools (dashboard, account, drills, trends).

| Role | Auth | Default landing | Pages |
|------|------|-----------------|-------|
| **Guest** | None | `/` | Guest scan, sign up, sign in |
| **Owner** | Email + password | `/dashboard` | **All member pages** + `/dashboard`, `/account`, `/simulate`, `/trends` |
| **Member** | Email + password | `/check` | `/check`, `/history`, `/analysis`, `/learn`, `/calendar`, `/alerts` |

### Owner navigation (top bar)

| Link | Route |
|------|-------|
| Household | `/dashboard` (+ `/account`, `/trends`, `/simulate` highlight active) |
| Scan | `/check` |
| Scan history | `/history` (owner's **personal** scans only) |
| Calendar | `/calendar` |
| Academy | `/learn` |

**Owner account menu:** My safety profile · Manage household · Household trends · Phishing drills · Academy · Sign out

### Member navigation (top bar)

| Link | Route |
|------|-------|
| Home | `/check` |
| Inbox | `/alerts` |
| Scan history | `/history` |
| Calendar | `/calendar` |
| Academy | `/learn` |

### Frontend routes

| Path | Purpose | Access |
|------|---------|--------|
| `/` | Home — guest scan (popup result), sign in, demo accounts | Public |
| `/signup` | Create owner account + household | Public |
| `/forgot-password` | Request reset link (demo exposes URL) | Public |
| `/reset-password?token=` | Set new password | Public |
| `/check` | Security Lab ("Scan") — camera / upload / paste → full pipeline | Owner + member |
| `/history` | Filterable Scan history (rich expandable cards) | Owner + member |
| `/learn` | Academy — courses, lessons, games (Scam or Safe?, Quiz Challenge), Study deck | Public browse; auth to generate |
| `/calendar` | Shared household calendar (all members see all events) + bill due dates | Owner + member |
| `/alerts` | Inbox — notifications with archive / restore / clear-all + detail popup | Owner + member |
| `/analysis` | Risk metrics + AI inference | Owner (household tabs) + member (solo) |
| `/dashboard` | Alerts, documents, household overview | Owner only |
| `/account` | Create / remove / reset member passwords (max 5) | Owner only |
| `/trends` | Trending scams feed | Public |
| `/simulate` | Phishing drills to members | Owner only |

`/scan` redirects to `/check` (legacy URL).

---

## Account management (household model)

| Flow | UI | API |
|------|-----|-----|
| Sign up (owner) | `/signup` | `POST /auth/signup` |
| Sign in | `/` | `POST /auth/login` |
| Forgot password | `/forgot-password` | `POST /auth/forgot-password` |
| Reset password | `/reset-password` | `POST /auth/reset-password` |
| Create member | `/account` | `POST /household/members` |
| Remove member | `/account` | `DELETE /household/members/{id}` |
| Reset member password | `/account` | `POST /household/members/{id}/reset-password` |
| Household overview | `/dashboard` | `GET /household/overview` |

### Demo household (Chen Family)

| Role | Email | Password | Notes |
|------|-------|----------|-------|
| Owner | `sarah@demo.guardianpost` | `1234` | 10 personal checks in seed |
| Member | `margaret@demo.guardianpost` | `0000` | Grandma, 36 checks |
| Member | `david@demo.guardianpost` | `david` | 24 checks |
| Member | `maya@demo.guardianpost` | `maya` | Daughter, 18 checks |
| Member | `ethan@demo.guardianpost` | `ethan` | Son, 14 checks |

**Seed scope:** 365 days · 102 documents · 28 drills · ~44 quizzes · 24 games · 27 calendar events.

**After any schema change:** `./start.sh seed --reset`

---

## Tier 1 — Core protection

### Instant scan
- **Guest:** `POST /check/guest` — home page paste, result shown in a **popup** (no save); max 10,000 characters
- **Household user:** `POST /documents` at `/check` (labelled **Scan**) — camera, file upload, paste (owners and members)
- **Scam-O-Meter** — 0–100 gauge (Safe / Caution / Scam). Verdict is rules-only (`scam_engine.py`, ~17 weighted signals incl. advance-fee, smishing, tech-support, account-suspension, gov/SSN threat, emergency/secrecy); thresholds: scam ≥ 42, caution ≥ 18.
- **Action cards** — numbered "what to do now" steps (`action_steps.py`)
- **Conversational follow-up** — ask a question about any scanned document (`POST /documents/{id}/ask`)
- **Add to calendar** — one-tap due-date entry appears when a bill has a due date
- **Voice read-aloud** — browser TTS (`VoiceReader.tsx`)
- **Privacy badge** — personal details removed before any AI processing; text not stored in plain form
- **Scanned message panel** — `redacted_text` shown in `VerdictView` (card + hero variants)
- **Member first-login tip** — age-band-specific safety tip shown once on first visit

### Document history
- `/history` (**Scan history**) — filter All / Safe / Caution / Scam; rich expandable cards (shared `ActivityRow`, same as the dashboard feed)
- Owners can toggle between **My scans** and **Whole household** view
- Pattern summary: repeated signals and most-flagged document types highlighted when ≥3 flagged items
- `GET /documents` — members see own docs; owners get household scope from API but **history page filters to personal scans** via `personalDocuments()` in `api.ts`
- Dashboard `/dashboard` shows **household-wide** activity feed

### Family alert loop
- Member checks → `Alert` + `HouseholdEvent` → owner dashboard
- Owner checks → logged to household feed (no "family notified" copy for self)
- **Alert triage** — scam alerts surfaced first, then caution, then safe, then other kinds
- Actions: Mark reviewed, Send reminder, Call, Resolved, Share summary
- Mock SMS/email in `NotificationLog`

### Accessibility
- Sticky bar: icon buttons for A− / A+, high contrast toggle
- Persisted in `localStorage` key `guardianpost-a11y` (`fontScale`, `highContrast`)
- `MotionConfig reducedMotion="user"` respects system preference

---

## Tier 2 — Bills & coordination

### Bill explainer
- Line items, due dates, dispute hints (`bill_explainer.py`, `BillBreakdownCard`)

### Shared calendar
- **Fully shared** — every household member (and the owner) sees all events, with each person's real name and colour
- `GET /calendar/feed` — merged manual entries + bill due dates from scanned documents (date parser handles `YYYY-MM-DD`, `MM/DD/YYYY`, and `Month DD, YYYY`)
- `POST /calendar/entries` — add entry manually or auto-added from a scan with a due date
- Bill-derived events carry the redacted message; the event detail has a **Show message** button to reveal it

### Compare similar checks
- `compare.py` — overlapping scam signal IDs on each document

### Share summary
- `GET /alerts/share/{document_id}` — clipboard-friendly text for family

### Weekly digest
- Rolling 7-day stats on the owner dashboard (total scans, flagged, confirmed scams, most-flagged document type)

---

## Tier 3 — Education & drills

### GuardianPost Academy (`/learn`)
Age bands: **All · Kids 8–12 · Teens · Adults · Seniors · Families**

**Tabs:** Courses · Lessons · Games · **Study deck** (the Quiz tab is gone — it's now a "Quiz Challenge" card inside Games).

| Content | Static JSON | Dynamic |
|---------|-------------|---------|
| 12 courses | `courses.json` | — |
| 36 elaborate lessons (intro, objectives, multi-section + examples, recap) | `lessons.json` | `POST /content/generate/lesson` |
| 9 games + **Scam or Safe?** triage round | `games.json`, `triage_messages.json` | `POST /content/generate/game` |
| Quiz bank (played as "Quiz Challenge") | `quiz_questions.json` | `POST /content/generate/quiz` |
| Study deck flashcards (flip to reveal; reshuffles each visit) | `scam_gallery.json` | — |
| Trending scams | `trending_scams.json` | — |

Game types: **inbox_triage** (timed "Scam or Safe?" with score/streak/lives + miss review), **scenario quiz**, **red flag hunt**, **match pairs** (`AcademyGame.tsx`).

Browse Academy without sign-in; sign in to generate AI content and submit quizzes.

When `LS_ENABLE_LLM=false`, dynamic content uses **smart templates** (`education_ai.py`).

### Phishing drills
- Owner sends practice scam → member sees on `/check`
- **Smart drill suggestions** — simulate page surfaces the scam type the selected member has failed most
- Pass/fail on `/simulate` history with per-member pass rate; emits `HouseholdEvent`

### Multi-channel intake
- Paste SMS/email on check or guest home; optional Tesseract OCR for images

---

## Analysis tab (`/analysis`)

Combines **collected metrics** + **AI/template inference**.

| Endpoint | Access |
|----------|--------|
| `GET /analysis/me` | Signed-in user — own profile |
| `GET /analysis/user/{id}` | Owner — one member |
| `GET /analysis/household` | Owner — all profiles + household summary |

**Per-account metrics:** checks, tier mix, avg/max score, trend (improving/stable/worsening), top scam signals, issues by category, quiz avg, drill pass rate, games played, recent checks.

**AI inference:** composite risk score 0–100, risk level (low/moderate/elevated/high), summary, scam patterns, vulnerabilities, recommendations, outlook.

Implementation: `backend/app/services/analysis.py`, UI: `AnalysisProfile.tsx`.

---

## Trending scams (`/trends`)

- Regional scam feed from `trending_scams.json`; severity badges (Critical / High / Moderate / Low)
- **Personalised matching** — "Matches your scans" badge when a trend overlaps with the user's own document signals
- Share button: uses Web Share API with clipboard fallback

---

## Document pipeline

```
photo / pasted text
  → OCR (optional, Tesseract)
  → scam_engine (deterministic signals + score + tier)
  → classifier (doc_type, sender, amount, due_date)
  → redaction (PII stripped before storage)
  → action_steps + bill_breakdown
  → explanation (template or optional LLM — never changes verdict)
  → persist Document + ScamAssessment
  → alerts + HouseholdEvent → owner
```

**Risk tiers:** `safe` · `caution` · `scam`

The LLM **never** changes the verdict — it only generates the plain-English explanation after the rules engine has decided.

---

## Complete API reference

### Auth
| Method | Path | Notes |
|--------|------|-------|
| POST | `/auth/signup` | Owner + household; per-email rate-limited |
| POST | `/auth/login` | Email + password (legacy name+pin still works) |
| POST | `/auth/logout` | |
| GET | `/auth/me` | 200 + null when logged out |
| POST | `/auth/forgot-password` | Demo: `demo_reset_url` when `LS_DEMO_EXPOSE_RESET_TOKEN=true` |
| POST | `/auth/reset-password` | |

### Check & documents
| Method | Path | Notes |
|--------|------|-------|
| POST | `/check/guest` | No auth, no save; max 10,000 chars |
| GET | `/check/instant` | Instant rule-based check (no save) |
| POST | `/documents` | Full pipeline + save (owner or member) |
| GET | `/documents` | History; household-scoped for owner, own docs for member |
| GET | `/documents/{id}` | |
| POST | `/documents/{id}/explain` | Re-run LLM explanation; rate-limited |
| POST | `/documents/{id}/ask` | Conversational follow-up question; rate-limited |

### Household
| Method | Path | Notes |
|--------|------|-------|
| GET | `/household/overview` | Owner — metrics + events |
| GET | `/household/members` | |
| POST | `/household/members` | Max 5 |
| DELETE | `/household/members/{id}` | Soft-delete (`is_active=false`) |
| POST | `/household/members/{id}/reset-password` | |

### Analysis
| Method | Path | Notes |
|--------|------|-------|
| GET | `/analysis/me` | TTL-cached |
| GET | `/analysis/user/{id}` | Owner only, TTL-cached |
| GET | `/analysis/household` | Owner only, TTL-cached |
| POST | `/analysis/me/refresh` | Force rebuild (manual Refresh button) |
| POST | `/analysis/user/{id}/refresh` | Owner only |
| POST | `/analysis/household/refresh` | Owner only |

Profiles are cached per subject with a TTL (`LS_ANALYSIS_CACHE_TTL_MINUTES`, default 360) and a background warmer regenerates expiring entries so the page is instant on open; the **Refresh** button forces a rebuild.

### Content / Academy
| Method | Path | Notes |
|--------|------|-------|
| GET | `/content/courses` | `?age_band=` |
| GET | `/content/lessons` | `?course_id=` or `?age_band=` |
| GET | `/content/games` | |
| GET | `/content/scam-gallery` | |
| GET | `/content/trending-scams` | |
| GET | `/content/quiz` | |
| POST | `/content/quiz/submit` | |
| POST | `/content/quiz/submit-dynamic` | |
| POST | `/content/generate/lesson` | Auth required |
| POST | `/content/generate/game` | |
| POST | `/content/generate/quiz` | |

### Alerts, calendar, drills, family
| Method | Path | Notes |
|--------|------|-------|
| GET | `/family/feed` | Owner dashboard data |
| GET | `/alerts/inbox` | `?view=active\|archived` |
| POST | `/alerts/inbox/mark-seen` | Bulk mark as seen |
| POST | `/alerts/inbox/archive` | Archive / restore one item |
| POST | `/alerts/inbox/clear` | Archive all visible items |
| PATCH | `/alerts/{id}?status=` | seen / resolved |
| POST | `/alerts/{id}/remind` | |
| GET | `/alerts/notifications` | Mock SMS/email log |
| GET | `/alerts/share/{document_id}` | Clipboard-friendly summary |
| GET | `/calendar` | |
| POST | `/calendar` | Add due-date entry |
| POST | `/simulate/send` | Owner → member |
| GET | `/simulate/pending` | Member |
| POST | `/simulate/{id}/respond` | |
| GET | `/simulate/history` | |
| GET | `/simulate/members` | Members eligible for drills |
| GET | `/simulate/drill-types` | Available drill type list |
| GET | `/healthz` | Feature flags |

---

## Data model (SQLite)

| Table | Purpose |
|-------|---------|
| `User` | email, role (owner/member), household_id, age_band, password hash, reset tokens |
| `Household` | name, owner_id |
| `HouseholdEvent` | member activity stream (document_checked, quiz_completed, drill_response, …) |
| `Document` | redacted text only — never raw OCR |
| `ScamAssessment` | score, tier, signals, action_steps, bill_breakdown |
| `Alert` | owner notifications |
| `NotificationLog` | mock SMS/email |
| `Simulation` | phishing drills |
| `CalendarEntry` | due dates from bills + manual entries |
| `UserSession` | DB-backed session for post-restart auth recovery |
| `AuditLog` | actor, action, target — append-only trail |
| `FamilyLink` | **legacy** — superseded by household_id but still referenced in alerts fallback |

---

## Frontend helpers (`lib/api.ts`)

| Helper | Purpose |
|--------|---------|
| `isOwner(u)` | `role === "owner"` or legacy `"family"` |
| `isMember(u)` | `role === "member"` or legacy `"senior"` |
| `isHouseholdUser(u)` | Owner or member — can use Check, Calendar, Academy |
| `personalDocuments(docs, user)` | Filter history to user's own scans (important for owners) |
| `navVariantForUser(u)` | `"owner"` \| `"member"` \| `"public"` for `WarmTopNav` |
| `askAboutDocument(docId, question)` | POST to `/documents/{id}/ask` |
| `createCalendarEntry(...)` | Add due-date entry from check result or manually |

---

## Configuration (`backend/.env`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `LS_REDACT_PII` | true | Strip PII before storage/LLM |
| `LS_ENABLE_OCR` | true | Tesseract for images |
| `LS_ENABLE_LLM` | false | Ollama/OpenRouter for explanations + Academy + Analysis |
| `LS_DEMO_EXPOSE_RESET_TOKEN` | true | Show reset URL in forgot-password response |
| `LS_LLM_PROVIDER` | ollama | or `openrouter` |
| `LS_LLM_MODEL` | llama3.1:8b | |

---

## Architecture

- **Backend:** FastAPI + SQLModel, SQLite at `backend/data/guardianpost.db`
- **Frontend:** Next.js 15 App Router, TypeScript, Tailwind 4, framer-motion
- **Layout:** `AuthenticatedLayout` + `WarmTopNav` + `WarmFooter` on logged-in pages; `AuthShell` for auth flows
- **Verdict UI:** `VerdictView.tsx` (`variant: "card" | "hero"`) — unified card + result view
- **Proxy:** `/api/*` → `http://127.0.0.1:8000`
- **Auth:** Cookie `ls_session` + CSRF double-submit (`ls_csrf`)
- **Verdict:** Always rules-based; LLM never overrides tier

---

## Out of scope (v1)

- Real email/SMS delivery (mock log only)
- OAuth (Google/Apple sign-in)
- Email verification on signup
- 2FA
- Native mobile app (responsive web + camera)
- Real bank/utility integrations
- Hardware / wearables
