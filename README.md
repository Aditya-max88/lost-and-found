# 🕵️ Lost & Found Detective

AI-powered campus Lost & Found. Anyone reports lost or found items from their phone (no sign-up). Five agents (Intake, Matcher, Verifier, Notifier, Recovery) analyse photos and descriptions, match reports by appearance, location and time, verify ownership with questions only the real owner can answer, and arrange the handover with a one-time code.

- **Deploy:** see [docs/DEPLOY.md](docs/DEPLOY.md)
- **Pitch:** [docs/PITCH.md](docs/PITCH.md) · **Judge Q&A:** [docs/JUDGE_QA.md](docs/JUDGE_QA.md)
- **Design:** [docs/design.md](docs/design.md)

## Run locally
```bash
npm install
cp .env.example .env.local   # optional: without keys it uses an in-memory store and rule-based agents
npm run dev
```

## Tests
```bash
npm test
```

## Stack
Next.js 16 · TypeScript · Supabase (Postgres + private Storage) · Google Gemini (`@google/genai`) · Vitest
