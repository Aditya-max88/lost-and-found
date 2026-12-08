# 🕵️ Lost & Found Detective

**An AI-powered campus Lost & Found where five cooperating agents match lost items with found ones, verify the real owner, and arrange the handover.**

🔗 **Live:** https://lost-and-found-eta-one.vercel.app

---

## Chosen vertical

**PS 01 — The Lost & Found Detective**
*Domain: Campus Life · Automation · Image Intelligence · Multi-Agent Collaboration*

> Develop an AI-powered Lost & Found platform that connects lost-item reports with found-item submissions by analysing images, descriptions, timestamps and locations. It should autonomously identify potential matches, verify ownership through relevant questions, notify users about possible matches, and facilitate recovery through a coordinated agentic workflow.

**Persona:** a college student who lost (or found) something on campus: an ID card, earphones, a wallet, a phone. They want it back fast, from their phone, without creating an account, and without a stranger being able to claim their things.

| Requirement in the problem statement | Where it's handled |
|---|---|
| Analyse **images** and **descriptions** | Intake Agent (Gemini vision): `lib/agents/intake.ts` |
| Use **timestamps** and **locations** | Matcher scoring: `lib/scoring.ts`, `lib/campus.ts` |
| **Autonomously** identify matches | Orchestrator runs on every new report: `lib/orchestrator.ts` |
| **Verify ownership** through questions | Verifier Agent: `lib/agents/verifier.ts` |
| **Notify** users | Notifier Agent → private tracking page: `lib/agents/notifier.ts` |
| **Facilitate recovery** | Recovery Agent: pickup plan + one-time handoff code: `lib/agents/recovery.ts` |
| **Coordinated agentic workflow** | Every hand-off is visible live in the Agent Control Room |

---

## How it works

```
 Report (photo + text + place + time)
        │
        ▼
 🔍 Intake ──► 🧩 Matcher ──► 🛡️ Verifier ──► 🔔 Notifier
   facts        scores ≥60%     3 questions      owner + finder
   public /     appearance 50   from hidden      tracking pages
   secret       place 25        details
                time 25              │ owner answers (2 of 3 correct)
                                     ▼
                               🤝 Recovery ──► handoff code ──► finder confirms ──► returned ✅
```

1. **Report.** Anyone opens the site and taps *I lost something* or *I found something*. Photos are resized in the browser (≤1024 px) before upload. They get a **private tracking link** (no sign-up), which is also remembered on their device.
2. **🔍 Intake Agent.** Gemini reads the photo and text and returns structured facts (category, brand, colour, visible text, marks). For **found** items it splits them into **public** facts (shown on the board) and **secret** facts (held back for verification). It also declines reports that are not physical belongings (people, jokes).
3. **🧩 Matcher Agent.** Compares the new report with open reports of the other kind **in the same category** (top 5). Score = **appearance 50%** (Gemini compares facts and both photos) + **location 25%** (same place 100, nearby building 60, elsewhere 20) + **time 25%** (found inside the lost window 100, fading to 0 at 72 h). **≥ 60%** is a match.
4. **🛡️ Verifier Agent.** Writes 3 questions from the found item's *secret* details, then grades the claimant's answers (lenient on wording, strict on facts). 2 of 3 correct passes, with at most 2 attempts.
5. **🔔 Notifier Agent.** Posts updates to the owner's and finder's private tracking pages.
6. **🤝 Recovery Agent.** After verification it unlocks the photo for the owner, writes a pickup plan and issues a **6-character handoff code**. The finder enters the code to mark the item returned.

The **Agent Control Room** (`/control-room`) shows every step live, without personal details.

### Decision logic based on user context
- **Lost vs found** decides which pool is searched and which side gets the quiz.
- **Category gate:** items only match the same kind of object.
- **Place and time context** change the score: a wallet lost in the Library at 10am matches one found there at 10:30 far more than one found across campus three days later.
- **Trust context:** a claimant who failed verification can't re-claim the same item, and an item with 2 failed claims is locked for the desk.
- **Availability context:** if the AI is slow, overloaded or out of quota, each agent falls back to rule-based logic, and it tries the next Gemini model first.

---

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router) + React 19 + TypeScript |
| AI | Google Gemini via `@google/genai` (vision + structured JSON output), automatic model fallback |
| Data | Supabase Postgres + private Storage bucket |
| Hosting | Vercel (Mumbai region) |
| Tests | Vitest (45 tests) + Playwright end-to-end check, GitHub Actions CI |

```
app/                 pages (home, report, board, control room, tracking) + API routes
lib/agents/          intake, matcher, verifier, notifier, recovery
lib/orchestrator.ts  the agent workflow
lib/api.ts           validation + privacy-filtered views
lib/store.ts         Supabase store (production) / in-memory store (local + tests)
lib/scoring.ts       appearance / location / time scoring
supabase/schema.sql  database tables, RLS, private bucket
tests/               unit + flow + security tests
docs/                design, deploy guide, pitch, judge Q&A
```

---

## Security & privacy
- **All data access is server-side** with the Supabase service key. Row Level Security is on with no public policies; photos sit in a **private** bucket.
- **Public views are filtered:** the board and Control Room never contain contacts, tracking tokens, secret facts, found-item titles or photos (tested).
- **Ownership proof:** quiz questions come from hidden details; the photo unlocks only after verification; the handoff code is checked in person.
- **Untrusted input:** form fields are validated and length-limited; photos are checked by file signature (JPEG/PNG/WebP); claimant answers are passed to the AI as delimited untrusted text (prompt-injection hardening); AI output is rendered as text, never HTML.
- **Abuse limits:** rate limits on reports, quiz answers and handoff codes; repeat-claim blocking.
- **Headers:** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (tracking links never leak), HSTS, Permissions-Policy.
- No secrets in the repo: keys live only in Vercel environment variables.

## Efficiency
- Photos are shrunk in the browser before upload.
- The Matcher pre-filters by category and status and scores at most 5 candidates in **one** AI call, so AI cost per report stays constant as the database grows.
- Agents run **after** the reporter gets their link (`after()`), so submitting stays fast.
- Notifications use templates, saving the free AI quota for analysis.
- On quota or overload errors there's no wasted retry: the next model is tried directly.

## Accessibility
- Semantic HTML, labelled form fields, skip-to-content link, visible keyboard focus.
- `aria-live` regions for the live agent feed and tracking updates; `role="alert"` for errors.
- High-contrast text on the dark theme; respects `prefers-reduced-motion`.
- Mobile-first layout (most students report from their phone); works without an account.

## Testing
```bash
npm install
npm test          # 45 tests: scoring, store, agents, full workflow, privacy, security
npm run build     # type-check + production build
```
The tests cover matching and scoring, the full lost → found → quiz → code → handover flow, failed and repeated claims, concurrent reports, the AI being unavailable, board/log/photo privacy, date validation, fake image uploads and rate limits. CI runs them on every push (`.github/workflows/ci.yml`).

## Run locally
```bash
npm install
cp .env.example .env.local   # optional: without keys it uses an in-memory store and rule-based agents
npm run dev
```
To deploy your own copy, follow [docs/DEPLOY.md](docs/DEPLOY.md).

---

## Assumptions
- **Single campus** with a fixed list of places (`lib/campus.ts`) and a hand-written "nearby" table. Rename them to match a real college.
- **No accounts:** a secret tracking link identifies each reporter, like a courier tracking number. If it's lost, the device remembers it; otherwise the desk can help.
- **Notifications are in-app** (tracking page), not SMS or email, so the system works instantly for everyone on free tiers.
- **Found items are kept somewhere safe** (with the finder or a desk) until the owner shows the handoff code in person.
- **Reports older than 60 days** are rejected (typo protection); times are in the reporter's local time zone.
- **The AI can be wrong**, so it never hands anything over by itself: a human finder always checks the code, and rule-based fallbacks keep the flow running if the AI is unavailable.
- Rate limits are per server instance (good enough for a campus; a shared store like Redis would make them global).

## More docs
[Design](docs/design.md) · [Deploy guide](docs/DEPLOY.md) · [Pitch](docs/PITCH.md) · [Judge Q&A](docs/JUDGE_QA.md)
