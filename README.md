# 🕵️ Lost & Found Detective

A smart, multi-agent assistant that reunites students with their lost belongings on a college campus.
Anyone can report a lost or found item from their phone, with no sign-up. Five cooperating AI agents read
the photo and description, find the likely match, check that the claimant is the real owner, and arrange a
safe handover with a one-time code.

| | |
|---|---|
| **Live demo** | https://lost-and-found-eta-one.vercel.app |
| **Chosen vertical** | Smart campus assistant: Lost & Found |
| **Persona** | A student who lost something on campus, and the student or staff member who found it |
| **Stack** | Next.js 16 (App Router) · TypeScript · Supabase (Postgres + private Storage) · Google Gemini · Vitest |
| **Docs** | [Deploy](docs/DEPLOY.md) · [Design](docs/design.md) · [Pitch](docs/PITCH.md) · [Judge Q&A](docs/JUDGE_QA.md) |


## Evaluation criteria at a glance

Where each judging area is addressed, and how to verify it in one command.

| Area | What we did | Evidence (files) | Verify |
|---|---|---|---|
| **Problem alignment** | A context-aware assistant for one persona (campus students): 5 agents decide category, privacy split, match, ownership and pickup from the report's photo, text, place and time | `lib/orchestrator.ts`, `lib/agents/*`, [§2](#2-approach-and-logic) | `npm test` (`tests/orchestrator.test.ts`) |
| **Code quality** | TypeScript strict mode, ESLint (Next.js core-web-vitals + TypeScript rules, zero warnings), one job per module, storage behind an interface | `tsconfig.json`, `eslint.config.mjs`, `lib/store.ts` | `npm run typecheck && npm run lint` |
| **Security** | Unguessable links, allow-listed responses, RLS-locked database, real-image check, rate limits, prompt-injection guard, CSP and hardening headers | `lib/api.ts`, `lib/security.ts`, `next.config.ts`, `supabase/schema.sql`, [§6](#6-security) | `npx vitest run tests/security.test.ts` |
| **Efficiency** | In-browser photo resize, background agents, category pre-filter, max 5 photos per AI call, model fallback memory | `app/report/[kind]/page.tsx`, `lib/ai.ts`, [§8](#8-efficiency) | `npm run build` |
| **Testing** | 53 Vitest tests in 9 suites: scoring, every agent's fallback, full lost → match → quiz → handoff flow, privacy leaks, races, security; CI on every push | `tests/`, `.github/workflows/ci.yml`, [§5](#5-testing) | `npm test` |
| **Accessibility** | Skip link, landmarks, labelled fields, live regions, `aria-pressed`/`aria-current`, focus rings, reduced motion, AA contrast; axe-core: 0 violations on 4 key pages at phone size | `app/layout.tsx`, `app/nav.tsx`, `app/globals.css`, [§7](#7-accessibility) | see §7 |

---

## 1. The problem

Campus lost and found usually means a WhatsApp group and a cupboard at the security desk. Reports are
scattered, nobody compares "lost" posts with "found" posts, and anyone can walk up and say "that's mine".
Owners give up, and finders have no safe way to hand things back.

## 2. Approach and logic

The assistant is built as a **pipeline of five small agents**, each with one job, one prompt and one
rule-based fallback. An orchestrator (`lib/orchestrator.ts`) decides which agent runs next from the
current state of the case, so the behaviour adapts to context: what was reported, where, when, by whom,
and what has already happened.

| Agent | Decides | Context it uses |
|---|---|---|
| 🔍 **Intake** (`lib/agents/intake.ts`) | What the item is; which details are safe to show publicly and which must stay secret; whether the report is a belonging at all | Photo (Gemini vision), description, report type |
| 🧩 **Matcher** (`lib/agents/matcher.ts`) | Which open reports of the opposite kind are the same item | Appearance (50%), campus location incl. nearby buildings (25%), time window (25%), past failed claims |
| 🛡️ **Verifier** (`lib/agents/verifier.ts`) | Whether a claimant is the real owner | Hidden details only the finder saw; the claimant's answers (treated as untrusted text) |
| 🔔 **Notifier** (`lib/agents/notifier.ts`) | What each person needs to hear next | Their role (owner or finder) and the case status |
| 🤝 **Recovery** (`lib/agents/recovery.ts`) | Where and when to collect the item | Where the finder left it, campus hours, current time |

Key decisions the assistant makes on its own:

- **Public vs secret facts.** Intake splits every found item into what the public board may show
  (category, colour, area) and identifying details (stickers, names, contents) that are kept back to quiz claimants.
- **Match threshold.** Pairs scoring 60% or more (`lib/scoring.ts`) become a claim. Items found *before*
  the loss window score 0 on time; the time score decays to 0 over 72 hours after the window.
- **Ownership quiz.** 3 questions, 2 must be right, 2 attempts per claim. A found item with 2 failed
  claims stops being auto-matched, and a claimant who failed once cannot simply re-report and try again.
- **First verified owner wins.** When one claim is verified, other open claims on that item are closed
  and those claimants are told politely.
- **Not a belonging.** Reports about people or emergencies are declined and pointed to campus security / 112.
- **Graceful degradation.** If Gemini is missing, slow (20 s timeout) or out of quota, every agent falls
  back to deterministic rules (keyword categories, colour/brand matching, word-overlap grading) and the
  Control Room marks those steps as fallbacks. The app never stops working because of the AI.

## 3. How the solution works

```
Report form ──► POST /api/items ──► validate + store ──► tracking link returned at once
                                         │
                                         ▼  (background, via next/server `after`)
                     Intake ─► Matcher ─► Verifier (quiz) ─► Notifier
                                                             │
Owner answers quiz ──► Verifier grades ──► Recovery: pickup plan + 6-char handoff code
Finder enters code ──► item marked Returned 🎉
```

1. **Report** (`/report/lost` or `/report/found`). The browser shrinks the photo to 1024 px JPEG before
   upload. The reporter immediately gets a private tracking link (`/track/<token>`), saved on the device.
2. **Analyse and match.** The agents run in the background and write every step to a public,
   privacy-safe log, shown live in the **Agent Control Room** (`/control-room`).
3. **Board** (`/board`). Lists open reports. Found items show only category, colour and area.
4. **Verify.** The owner answers the quiz on their tracking page. On success the photo unlocks and the
   owner gets a pickup plan and handoff code. The finder never sees the code.
5. **Hand over.** The finder types the owner's code on their own tracking page to close the case.

### Project structure

```
app/            Pages (home, board, report, track, control-room) and API routes (app/api/*)
lib/agents/     The five agents
lib/orchestrator.ts  Runs the agents and enforces the claim rules
lib/api.ts      Input validation and the privacy filter for every response
lib/store.ts    Storage interface: Supabase in production, in-memory for local dev and tests
lib/security.ts Image signature check and rate limiting
lib/ai.ts       Gemini wrapper: JSON schema output, timeout, model fallback chain
supabase/schema.sql  Database schema (RLS on, server-only access)
tests/          Vitest suites
```

## 4. Running it

```bash
npm install
cp .env.example .env.local   # optional; without keys it uses an in-memory store and rule-based agents
npm run dev                  # http://localhost:3000
```

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Enables AI vision, matching, quiz writing and grading. Optional. |
| `GEMINI_MODEL` | Optional comma-separated model fallback list. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Persistent storage. Optional locally. |

Deployment steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

## 5. Testing

```bash
npm test          # Vitest: 53 tests in 9 suites, about 1 second, no network or API keys needed
npm run typecheck # TypeScript strict mode
npm run lint      # ESLint, zero warnings allowed
npm run check     # all three
```

| Suite | Covers |
|---|---|
| `tests/scoring.test.ts` | Time-window maths, weights, rule-based appearance score |
| `tests/agents.test.ts` | Each agent's rule-based fallback (category, colours, quiz, grading) |
| `tests/orchestrator.test.ts` | Full flow: lost → match → quiz → verified → handoff code → returned |
| `tests/api.test.ts` | Input validation; the public board and tracking views never leak contact details, secret facts, tokens or photos |
| `tests/review-fixes.test.ts` | Fallback grading ignores public words, claim limits, repeat claimants, concurrent matching, private agent log |
| `tests/polish.test.ts` | Category guard, date limits, board wording, no internal ids in the public log |
| `tests/store.test.ts` | In-memory store contract (same interface as Supabase) |
| `tests/security.test.ts` | Image signature check, rate limiting, handoff brute-force lockout, security headers |
| `tests/my-reports.test.ts` | Saved-links storage survives corrupted data |

Tests run against the in-memory store with the AI switched off, so they are fast and deterministic.
GitHub Actions (`.github/workflows/ci.yml`) runs type-check, lint, tests and a production build on every push.

## 6. Security

- **No accounts, unguessable links.** Each report gets a 144-bit random token (`crypto.randomBytes`);
  handoff codes use `crypto.randomInt` over an unambiguous alphabet.
- **Least data exposure.** `lib/api.ts` builds every response from an allow-list. Contact details,
  secret facts, tokens and photo paths never leave the server. Found-item photos are served only to the
  finder or to an owner who passed verification.
- **Database.** Supabase Row Level Security is on with no policies, so only the server's service key
  can read or write; photos live in a private bucket.
- **Input validation.** Length limits on every field, a fixed list of campus places, date sanity checks,
  6 MB photo limit, and the photo's real bytes are checked (JPEG/PNG/WebP/GIF only) rather than trusting
  the browser's MIME type, so no SVG/HTML can be stored.
- **Abuse limits.** Per-client rate limits on reporting, quiz answers and handoff codes, on top of the
  quiz's own attempt limits.
- **Prompt-injection defence.** Claimant answers are wrapped in delimiters, stripped of those
  delimiters and labelled as untrusted; the model returns only booleans against a JSON schema.
- **HTTP headers.** Content-Security-Policy, `Referrer-Policy: no-referrer` (so tracking tokens in URLs
  never leak), `X-Content-Type-Options`, `X-Frame-Options: DENY`, HSTS and a restrictive Permissions-Policy.
- **Secrets** come only from environment variables; `.env*` files are git-ignored.

## 7. Accessibility

- Semantic landmarks, a "Skip to main content" link, and `aria-current` on the active nav item.
- Every form field has a visible label; errors are announced with `role="alert"`; autocomplete hints on name and contact.
- Board filters are toggle buttons with `aria-pressed`; result counts and the live Control Room feed use polite live regions.
- Decorative emoji are hidden from screen readers.
- Clear `:focus-visible` rings, readable contrast on the dark theme, and `prefers-reduced-motion` turns off animation.
- Mobile-first layout with a wrapping menu, checked at 390 px width (iPhone 13) with no horizontal scrolling.
- Home, Board, Report and Control Room pass an automated axe-core audit (WCAG 2.1 A/AA + best-practice
  rules) with zero violations, run in headless Chromium against the production build.

## 8. Efficiency

- Photos are resized in the browser before upload (smaller uploads, cheaper AI calls).
- Agents run after the response is sent, so reporting feels instant.
- Matching only compares open items of the same category, and sends at most 5 candidate photos to the AI.
- The Gemini wrapper remembers which model last worked and skips models that are out of quota.
- No UI framework or client-side state library: the client bundle is just React and a few pages.

## 9. Assumptions

- The app serves **one campus**; places are a fixed list in `lib/campus.ts` (with a "nearby" map) that a college edits once.
- Reports older than **60 days** are out of scope; campus pickup hours are **9 am to 5 pm** (IST).
- Users have a phone with a browser and camera. No app install and no login are needed; a person keeps
  their private tracking link (it is also saved on their device).
- Notifications appear on the tracking page; there is no SMS or email sending.
- The finder physically keeps the item (or leaves it at a desk) and is honest about where it is; the
  handoff code proves the right person collected it.
- Without a Gemini key or Supabase, the app still runs with rule-based agents and an in-memory store
  (data resets on restart). The in-memory rate limiter is per server instance.
