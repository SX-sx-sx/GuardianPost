# GuardianPost

**Bills, messages & scams — explained for your whole family.**

GuardianPost is a family protection hub for **every age** — kids, teens, adults, and seniors. Check suspicious mail and messages, learn with an age-banded Academy, manage a household of up to five family accounts, and review AI-powered risk analysis — all privacy-first and auditable.

Built for the AI@Home competition track. Runs fully offline with no API keys by default.

> See [FEATURES.md](./FEATURES.md) for the full feature guide and API reference.

---

## Why it matters

- Scammers target every age — from Robux texts to Medicare calls to fake utility shutoffs.
- Real bills are dense; families cannot read every message that arrives.
- GuardianPost gives a plain-English verdict, action steps, education, and a household loop so owners see what members face — while owners use the same check and learn tools as everyone else.

---

## Features at a glance

| Area | What you get |
|------|----------------|
| **Instant check** | Guest try + household photo / upload / paste (owners and members) |
| **Scam-O-Meter & action cards** | 0–100 risk gauge + "what to do now" steps |
| **Conversational follow-up** | Ask a question about any checked document |
| **Bill explainer** | Line items, due dates, dispute hints |
| **Add to calendar** | One-tap due-date entry from bill results |
| **Household accounts** | 1 owner + up to 5 members; sign up, forgot/reset password |
| **Owner = user + admin** | Owners get every member feature **plus** dashboard, trends, drills, account |
| **Analysis tab** | Metrics + AI risk profiles (owner sees whole household + own profile) |
| **Academy** | Courses, lessons, games, quizzes — static + AI-generated |
| **Dashboard & alerts** | Owner sees member activity, mark reviewed, share summaries, alert triage |
| **Calendar** | Shared due dates from bills |
| **Phishing drills** | Owner sends practice scams with smart drill suggestions; member responds on Check |
| **Trending scams** | Regional feed with "matches your scans" personalisation |
| **Weekly digest** | Rolling 7-day household stats on the owner dashboard |
| **Accessibility** | A+/A−, high contrast, voice read-aloud |

Full details: **[FEATURES.md](./FEATURES.md)**

---

## How it works

```
photo / pasted text
   → OCR (optional, local Tesseract)
   → scam signal detection (deterministic rules)
   → document classification + PII redaction
   → action steps + bill breakdown
   → explanation (template or optional LLM — never changes verdict)
   → save + alert household owner + record event
```

| Tier | Meaning |
|------|---------|
| Safe | No common scam signals |
| Caution | Some warning signs |
| Scam | Strong signals (gift cards, threats, wire demands, etc.) |

---

## Quick start

**Requirements:** Python 3.8+, Node 18+ (20 recommended). Tesseract optional for photo OCR.

```bash
cd GuardianPost
./start.sh            # setup + seed + start backend (:8000) + frontend (:3000)
```

Open **http://localhost:3000**

After schema or model changes:

```bash
./start.sh seed --reset
./start.sh start
```

| Command | Purpose |
|---------|---------|
| `./start.sh setup` | Install deps, create `.env` |
| `./start.sh seed` | Load demo data |
| `./start.sh seed --reset` | Drop DB, recreate schema, reseed |
| `./start.sh start` | Start servers (wipes `.next` to avoid chunk 404s) |
| `./start.sh stop` | Stop both |
| `./start.sh status` | Show PIDs |

---

## Demo accounts

| Role | Email | Password |
|------|-------|----------|
| **Owner** | `sarah@demo.guardianpost` | `1234` |
| **Member** (Margaret) | `margaret@demo.guardianpost` | `0000` |
| **Member** (David) | `david@demo.guardianpost` | `david` |
| **Member** (Maya) | `maya@demo.guardianpost` | `maya` |
| **Member** (Ethan) | `ethan@demo.guardianpost` | `ethan` |

Household: **Chen Family**. Seed spreads **102 checks** across **365 days** (Margaret 36, David 24, Maya 18, Ethan 14, Sarah 10), plus drills, quizzes, games, and calendar events.

**Create your own household:** `/signup` → add members at `/account`.

---

## Demo script (~5 minutes)

1. **Home** — paste a scam in **Try free** → instant verdict (no login).
2. Sign in as **Sarah** → **Household** dashboard + **Analysis** (household tabs).
3. **Sarah** → **Check** — run a personal scan; use the follow-up box to ask a question about the result.
4. **Sarah** → **My checks** — personal history only; household-wide activity stays on the dashboard.
5. **Account** — view member admin (four members already linked).
6. Sign in as **Margaret** → **Check** a message; **Analysis** shows her risk profile.
7. **Academy** (`/learn`) — pick age band, play a game, generate AI quiz (if LLM on).
8. **Sarah** → **Drills** — send a practice scam (tip highlights the type Margaret fails most); Margaret responds on Check.
9. **Calendar**, **Trends** (see "Matches your scans" badges), alert triage (scam → caution → safe order).

---

## Pages

| Path | Who | Purpose |
|------|-----|---------|
| `/` | Guest + sign in | Landing, guest check |
| `/signup`, `/forgot-password`, `/reset-password` | Auth | Account flows |
| `/check`, `/history`, `/learn`, `/calendar`, `/analysis` | **Owner + member** | Scan, personal history, Academy, calendar, safety profile |
| `/trends` | Public | Regional trending scams feed |
| `/dashboard`, `/account`, `/simulate` | **Owner only** | Household admin, member CRUD, drills |

**Login landing:** owners → `/dashboard`; members → `/check`. Owners can reach every member route from the top nav.

---

## Architecture

- **Backend** — FastAPI + SQLModel, SQLite (`backend/data/guardianpost.db`). Pipeline: [`backend/app/services/pipeline.py`](backend/app/services/pipeline.py).
- **Frontend** — Next.js 15 App Router, TypeScript, Tailwind 4. Shared shell: `AuthenticatedLayout` + `WarmTopNav`. API client: [`frontend/lib/api.ts`](frontend/lib/api.ts).
- **Proxy** — Next.js rewrites `/api` → backend; cookies stay first-party.

### Key API groups

Auth · Documents/Check · Household · Analysis · Content/Academy · Alerts · Calendar · Simulate

See [FEATURES.md](./FEATURES.md) for the full endpoint table.

---

## Configuration

Copy [`backend/.env.example`](backend/.env.example) → `backend/.env`:

```bash
LS_REDACT_PII=true
LS_ENABLE_OCR=true
LS_ENABLE_LLM=false          # set true for AI explanations, Academy, Analysis
LS_DEMO_EXPOSE_RESET_TOKEN=true   # show reset link in forgot-password (demo)
```

Optional LLM (Ollama):

```bash
LS_ENABLE_LLM=true
LS_LLM_PROVIDER=ollama
LS_LLM_MODEL=llama3.1:8b
```

---

## Project layout

```
GuardianPost/
  README.md
  FEATURES.md
  start.sh
  backend/
    app/
      models.py            # User, Household, HouseholdEvent, Document, …
      routes/              # auth, documents, household, analysis, content, …
      services/            # pipeline, analysis, household, education_ai, …
      data/                # courses, lessons, games, quiz, gallery, trends JSON
      scripts/seed_demo.py # 365-day demo household
  frontend/
    app/                   # all pages (see FEATURES.md)
    components/            # VerdictView, AnalysisProfile, AcademyGame, WarmTopNav, …
    contexts/AccessibilityContext.tsx
    lib/api.ts
```

---

## Documentation

| File | Contents |
|------|----------|
| [README.md](./README.md) | Overview, quick start, demo accounts |
| [FEATURES.md](./FEATURES.md) | Full feature list, API reference, roles, config |

---

## Out of scope (v1)

No hardware. No native app. No real payment or bank integrations. No production email (mock notification log only).
