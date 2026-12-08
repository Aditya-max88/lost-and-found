# The Lost & Found Detective — Design

*College hackathon, PS 01. Presentation deadline 5:00 pm IST, 2026-12-08. Solo presenter, not a coder: Claude builds, presenter explains and operates.*

## Intent
A **real, public platform** that any student can open on their phone, with no special accounts, to report lost or found items. Five AI agents then match, verify and arrange the return. It must also present well, since the top 3 are chosen from the presentations. The presenter explicitly does **not** want a staged demo: everything shown must actually work.

## Goals
- Cover every verb in the problem statement for real: **analyse** images, descriptions, timestamps and locations; **match** autonomously; **verify** ownership with questions; **notify** users; **coordinate** recovery through agents.
- Make the multi-agent collaboration *visible*: a live "Agent Control Room" where each agent's handoff and reasoning appears as it happens.
- Public URL, works on phones, no sign-up for students.
- Simple enough for the presenter to explain every part.

## Non-goals
- SMS or WhatsApp delivery (notifications appear on the reporter's private tracking page).
- Full user accounts or logins.
- An admin console beyond what the flow needs.

## Anti-goals (would fail even if it "works")
- Anything staged, scripted or canned.
- A stranger claiming an item just by looking at the public listing. Found-item photos and identifying details stay hidden until the claimant passes verification.
- The site breaking when an AI call fails or is slow. Every agent call has a timeout and a rule-based fallback.
- Leaking reporters' phone or email numbers publicly.

## Approaches considered
| | Approach | Trade-off |
|---|---|---|
| ✘ | Claude-hosted artifact page | No keys needed, but every user must be signed in to Claude. Ruled out because "anyone" must be able to use it. |
| **✔** | **Next.js on Vercel + Supabase (Postgres + photo storage + realtime) + Gemini API** | All free tiers, a public URL, real vision AI. The presenter creates 4 free accounts. |
| ✘ | Firebase + Gemini | Photo storage now needs a billing card. |
| ✘ | Flask on Render | Free servers wipe data on restart. |

**Picked:** Next.js + Vercel + Supabase + Gemini (presenter delegated the choice; Claude's call).

## How it works

### No sign-up: private tracking links
When anyone files a report they give a name and a contact (phone or email, never shown publicly). They get a **private tracking link** (`/track/<secret token>`), like a claim ticket. Match alerts, verification questions, status and the pickup code all appear there. The link is shown once with "copy" and "save to WhatsApp" buttons. Re-sending a lost link is out of scope, so the page tells them clearly to save it.

### Pages
1. **Home:** two big buttons, "I lost something" and "I found something", plus live counters (open items, items returned).
2. **Report Lost:** photo (optional), description, campus location, time window (from–to).
3. **Report Found:** photo (required), description, location found, time found, where it's kept now (e.g. "Security desk, Main Gate").
4. **Board:** open lost and found items. Found items show only category, colour and area, with no photo and no unique details.
5. **Agent Control Room:** live feed of every agent action across the platform (Supabase realtime). Contact details are never shown.
6. **Tracking page** (private link): status timeline, match notifications, the ownership quiz (for owners), the claim outcome (for finders), the pickup plan and the handoff code.

### The five agents (each one is a Gemini call with its own role prompt, run on the server)
1. **Intake Agent:** reads photo + text and returns structured facts: category, brand, colour, visible text, distinguishing marks. For found items it splits facts into **public** (shown on the board) and **secret** (held back for verification, e.g. sticker, crack, wallpaper, contents).
2. **Matcher Agent:** for every new report, pre-filters the opposite pool by category (and open status), then scores the top 5 candidates:
   - **Appearance & description: 50%** (Gemini compares facts, plus both photos when available)
   - **Location: 25%** (same spot 100, nearby 60, elsewhere on campus 20, from a fixed campus table)
   - **Time: 25%** (found inside the lost window 100, decaying over 72 h)
   Matches of 60% or more are saved with a one-line reason per factor.
3. **Verifier Agent:** generates 3 questions from the found item's secret facts, then grades the owner's free-text answers (lenient on wording, strict on facts). 2 out of 3 correct = verified. A maximum of 2 attempts per match.
4. **Notifier Agent:** writes the messages that appear on the owner's and finder's tracking pages.
5. **Recovery Agent:** after verification, writes the pickup plan (where the item is kept, a suggested time) and issues a 6-character handoff code. The finder or desk marks the item returned by entering the code on their tracking page.

**Orchestrator:** plain server code (not AI) runs the chain: Intake → Matcher → Notifier → (owner answers) → Verifier → Recovery → Notifier. Every step writes a row to `agent_log`, which feeds the Control Room.

### Data (Supabase)
Tables: `items` (kind lost/found, details, facts_public, facts_secret, photo path, location, times, status, tracking token, contact), `matches` (lost_id, found_id, scores, reasons, status, questions, attempts, handoff code), `notifications`, `agent_log`. Only the server (with the Supabase service key) reads or writes, so secrets, contacts and tokens never reach the browser except the visitor's own. Photos go to a **private** storage bucket and are served by the server only to the item's reporter or a verified owner.

### Campus locations
A fixed list: Library, Canteen, Main Gate, Admin Block, Block A, Block B, Block C, Labs, Auditorium, Sports Ground, Hostel, Parking, plus a hand-written "nearby" table. It's easy to rename to the real college's places.

### Reliability
- Every Gemini call has a 25 s timeout and one retry. If it still fails, Matcher falls back to the rule score (category + location + time), Verifier falls back to keyword matching against the secret facts, and the Control Room shows the fallback honestly.
- All AI output is rendered as plain text.
- Photos are resized in the browser (≤1024 px) before upload.

## Extra deliverables for the presenter
- `docs/DEPLOY.md`: click-by-click setup (Supabase SQL, keys into Vercel).
- `docs/PITCH.md`: a 5-minute walkthrough of the live platform.
- `docs/JUDGE_QA.md`: likely judge questions with short answers.

## Schedule (IST)
- now–2:45: build
- 2:45–3:30: deploy, test end to end on a phone
- 3:30–5:00: presenter rehearses, final fixes

## Left to the builder
Visual styling, exact prompts, UI wording, which Gemini model (a current fast, vision-capable Flash model).
