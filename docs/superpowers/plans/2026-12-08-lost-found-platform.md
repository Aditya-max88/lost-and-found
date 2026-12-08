# Lost & Found Detective Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public web platform where anyone reports lost/found items and five AI agents match, verify ownership and arrange the return.

**Architecture:** Next.js (App Router) app. All data access and AI calls run in server route handlers; the browser never sees contacts, secret facts, tokens or photos of others. A `Store` interface has a Supabase implementation (production) and an in-memory one (local dev/tests when Supabase env vars are absent). Agents are small functions around one Gemini JSON call each, with rule-based fallbacks; a plain-code orchestrator chains them and writes `agent_log`.

**Tech Stack:** Next.js 16, React, TypeScript, `@google/genai`, `@supabase/supabase-js`, Vitest. Hosting: Vercel. DB/storage: Supabase.

**Spec:** `docs/design.md`

## Global Constraints
- No staged/canned behaviour: every agent result comes from Gemini or from the stated rule fallback, and the log says which.
- Match threshold 60. Weights: appearance 50%, location 25%, time 25%.
- Location score: same 100, nearby 60, elsewhere 20. Time: inside lost window 100, decaying linearly to 0 at 72 h outside it.
- Verification: 3 questions, ≥2 correct passes, max 2 attempts per match.
- Handoff code: 6 characters, uppercase, no ambiguous chars (0/O/1/I).
- Gemini call: 25 s timeout, 1 retry, then fallback. Model from `GEMINI_MODEL`, default `gemini-flash-latest`.
- AI output and user text rendered as text only (React default escaping; never `dangerouslySetInnerHTML`).
- Photos resized client-side to ≤1024 px JPEG.
- Contacts, secret facts, tracking tokens never returned by public endpoints.

## Review Focus
- Report submitted with no photo (lost items allow it) → Intake runs text-only, matcher uses text + rules.
- Gemini key missing/quota exhausted → full flow still works on fallbacks; log entries marked "fallback". (Test: orchestrator with AI disabled, Task 4.)
- Owner fails the quiz twice → match marked `failed`, quiz locked, finder notified. (Test in Task 4.)
- Second claimant on an already-returned/verified found item → other matches for that found item closed. (Test in Task 4.)
- Invalid/unknown tracking token or wrong handoff code → 404 / clear error, no data leak. (Tests in Task 5.)

---

### Task 1: Scaffold + pure scoring logic

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`, `.env.example`
- Create: `lib/campus.ts`, `lib/scoring.ts`, `lib/codes.ts`, `lib/types.ts`
- Test: `tests/scoring.test.ts`

**Interfaces — Produces:**
- `LOCATIONS: string[]`; `locationScore(a: string, b: string): number`
- `timeScore(lostFrom: string, lostTo: string, foundAt: string): number` (ISO strings)
- `combineScore(s: {appearance: number; location: number; time: number}): number` (rounded int)
- `ruleAppearance(lost: Facts, found: Facts): number` (category match 50 + colour 25 + brand 25)
- `newToken(): string` (24+ url-safe chars); `newHandoffCode(): string`
- Types in `lib/types.ts`: `Facts {category; brand; colour; visibleText; marks: string[]; summary}`, `Item {id; kind: 'lost'|'found'; title; description; location; lostFrom?; lostTo?; foundAt?; keptAt?; reporterName; contact; token; photoPath?; factsPublic?: Facts; factsSecret?: string[]; status: 'open'|'matched'|'returned'; createdAt}`, `Match {id; lostId; foundId; score; parts:{appearance;location;time}; reasons: string[]; status: 'pending_verification'|'verified'|'failed'|'closed'|'returned'; questions: string[]; attempts: number; handoffCode?; pickupPlan?; createdAt}`, `Note {id; itemId; text; createdAt}`, `LogEntry {id; agent; action; detail; fallback: boolean; createdAt}`

- [ ] Step 1: tests — `locationScore('Library','Library')===100`, nearby pair `===60`, unrelated `===20`; `timeScore` inside window 100, 36 h after window 50, 80 h after 0; `combineScore({appearance:80,location:100,time:100})===90`; `newHandoffCode()` matches `/^[A-HJ-NP-Z2-9]{6}$/`.
- [ ] Step 2: run `npx vitest run` → FAIL. Step 3: implement. Step 4: PASS. Step 5: commit.

### Task 2: Store (memory + Supabase) and schema

**Files:** Create `lib/store.ts`, `supabase/schema.sql`; Test `tests/store.test.ts`

**Interfaces — Produces:** `getStore(): Store` with
`createItem(i: Omit<Item,'id'|'createdAt'>)`, `getItem(id)`, `getItemByToken(token)`, `listItems(kind?, status?)`, `updateItem(id, patch)`, `createMatch`, `getMatch(id)`, `listMatchesFor(itemId)`, `updateMatch(id, patch)`, `addNote(itemId, text)`, `listNotes(itemId)`, `log(agent, action, detail, fallback?)`, `listLog(limit)`, `putPhoto(path, bytes, mime)`, `getPhoto(path): {bytes, mime}|null` — all async. Uses Supabase when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, else memory (on `globalThis` so it survives dev reloads).

- [ ] Step 1: memory-store tests: create/get/byToken/update item; listMatchesFor finds by lost or found id; log ordering newest first.
- [ ] Steps 2–5: fail → implement (both impls; Supabase impl maps camelCase ↔ snake_case, bucket `photos` private) → pass → commit. `schema.sql` creates tables `items`, `matches`, `notes`, `agent_log` (RLS enabled, no policies → only service role) and private bucket `photos`.

### Task 3: AI wrapper + five agents

**Files:** Create `lib/ai.ts`, `lib/agents/{intake,matcher,verifier,notifier,recovery}.ts`; Test `tests/agents.test.ts`

**Interfaces — Produces:**
- `aiJson<T>(opts:{system: string; prompt: string; schema: object; images?: {mime: string; data: Buffer}[]}): Promise<T|null>` — null on missing key / timeout / error after 1 retry.
- `intake(item, photo?): Promise<{publicFacts: Facts; secretFacts: string[]; fallback: boolean}>` — fallback: category from keyword map on description, secret facts = []
- `scoreCandidates(newItem, candidates: Item[], photos): Promise<{candidateId; parts; score; reasons: string[]; fallback}[]>` — rules for location/time always; appearance from AI (one call scoring up to 5 candidates) else `ruleAppearance`
- `makeQuestions(found: Item): Promise<{questions: string[]; fallback}>` — fallback from secret facts / public facts ("What colour…", "What brand…", "Describe one distinguishing mark")
- `grade(found: Item, questions, answers: string[]): Promise<{correct: boolean[]; fallback}>` — fallback: keyword overlap with secret+public facts
- `notifyText(kind: 'match_owner'|'match_finder'|'verified_owner'|'verified_finder'|'failed_owner'|'failed_finder'|'returned', ctx): Promise<string>` — templates; AI only polishes (optional)
- `recoveryPlan(found: Item): Promise<{plan: string; fallback}>`

- [ ] Step 1: tests with AI disabled (no `GEMINI_API_KEY`): intake fallback gives category `'wallet'` for "lost my brown leather wallet"; `grade` fallback marks an answer containing a secret fact correct; `makeQuestions` returns exactly 3.
- [ ] Steps 2–5: fail → implement → pass → commit.

### Task 4: Orchestrator

**Files:** Create `lib/orchestrator.ts`; Test `tests/orchestrator.test.ts`

**Interfaces — Produces:** `processNewItem(itemId): Promise<void>`, `submitAnswers(matchId, ownerToken, answers): Promise<{passed: boolean; attemptsLeft: number}>`, `confirmHandoff(matchId, finderToken, code): Promise<boolean>`. Every step calls `store.log(...)`.

Flow: Intake → save facts → Matcher vs open opposite-kind items → for each score ≥60: create match (questions from Verifier on the found item), notes to owner + finder. Answers: grade; ≥2 correct → verified, Recovery plan + handoff code, other pending matches of that found item → `closed`; else attempts++, at 2 → `failed`. Handoff: correct code from finder token → match `returned`, both items `returned`.

- [ ] Step 1: tests (memory store, AI off): lost "black wallet Library" + found "black wallet Library" → one match ≥60, owner has a note; correct answers → verified + 6-char code; wrong twice → failed; second match on same found item closed after first verified; wrong handoff code → false.
- [ ] Steps 2–5.

### Task 5: API routes

**Files:** `app/api/items/route.ts` (POST multipart create → returns `{token}`, runs `processNewItem` via `after()`; GET public board), `app/api/track/[token]/route.ts` (GET own item, notes, matches with role-appropriate fields), `app/api/matches/[id]/answers/route.ts`, `app/api/matches/[id]/handoff/route.ts`, `app/api/log/route.ts`, `app/api/stats/route.ts`, `app/api/photo/route.ts` (`?item=&token=`; allowed if token is the item's own, or owner token of a verified match on that found item). Test `tests/api.test.ts` (call handlers directly).

- [ ] Tests: board GET never contains `contact`, `token`, `factsSecret`, `photoPath`; unknown token → 404; photo of found item with a stranger's token → 403.
- [ ] Steps 2–5.

### Task 6: UI pages

**Files:** `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `app/report/[kind]/page.tsx` (+ client `ReportForm.tsx` with client-side resize), `app/board/page.tsx`, `app/control-room/page.tsx` (polls `/api/log` every 3 s), `app/track/[token]/page.tsx` (polls every 4 s; quiz; handoff entry; copy/WhatsApp share of link).

- [ ] `npm run build` passes; Playwright smoke: report lost + found locally with memory store → tracking page shows match and quiz; Control Room shows entries. Commit.

### Task 7: Presenter docs + deploy
`docs/DEPLOY.md`, `docs/PITCH.md`, `docs/JUDGE_QA.md`, `README.md`; push to GitHub; deploy to Vercel; test on real Supabase + Gemini.
