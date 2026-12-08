# Likely judge questions, with short answers

**How does matching work?**
Each new report is compared with open reports of the other kind in the same category. The score is 50% appearance (Gemini compares the extracted facts *and* both photos), 25% location (same place 100, nearby building 60, elsewhere 20) and 25% time (found within the lost window 100, fading to 0 after 72 hours). 60% or more counts as a match.

**Why is it "multi-agent" and not one prompt?**
Each agent has one job, its own instructions and its own fallback: Intake (understand), Matcher (rank), Verifier (quiz and grade), Notifier (communicate), Recovery (handover). An orchestrator passes work between them, and every handoff is visible in the Control Room. If one agent fails, the others still work.

**How do you stop someone claiming an item that isn't theirs?**
When a found item is reported, the Intake Agent splits what it sees into public facts (category, colour, area) and secret facts (stickers, scratches, contents, names). The board shows only public facts. Claimants must answer 3 questions generated from the secret facts, 2 correct to pass, with at most 2 attempts. Only then does the photo unlock and a one-time handoff code get issued, which the finder checks in person.

**What about privacy?**
Phone numbers and emails are never shown to anyone. All data access happens on the server. The database has row-level security on with no public access, and photos are in a private storage bucket served only to the finder or a verified owner.

**No login? How do people get updates?**
Each report gets a secret tracking link, like a courier tracking number. It's also remembered on that phone. Free-tier email/SMS login is rate-limited and would break with many users; this works for everyone instantly.

**What if the AI is down or out of quota?**
Every agent has a rule-based backup (keyword category and colour detection, rule scoring, keyword grading, template pickup plan). The flow never stops, and the Control Room marks those steps "rule-based".

**Does it scale?**
It runs on serverless infrastructure (Vercel functions, Supabase Postgres). The matcher pre-filters by category and status before calling the AI, and only scores the top 5 candidates, so AI cost per report stays constant as the database grows.

**What would you add next?**
WhatsApp/SMS notifications, a security-desk dashboard to log items in bulk, multiple campuses, image embeddings for faster pre-filtering, and analytics on where things get lost most.

**Tech stack?**
Next.js 16 (TypeScript) on Vercel · Supabase (Postgres + Storage) · Google Gemini (vision + structured JSON output) · 30 automated tests (Vitest) · tested end to end with Playwright.
