# 5-minute pitch: Lost & Found Detective

**Before you go on stage (15 min before):**
- Ask a friend to **report a FOUND item** on the live site with a photo: e.g. *your* earphones case, found at "Library", kept at "Security desk, Main Gate". In the description they write something only the owner would know (e.g. "has a small Spider-Man sticker, left earbud scratched").
- On the laptop open 3 tabs: **Home**, **Agent Control Room**, and your phone screen-mirrored (or just the laptop).
- Make a QR code of your site link (any free QR site) and put it on your last slide.

---

### 0:00–0:45 · The problem
"Every week on our campus, ID cards, earphones, wallets and phones go missing. Lost and found today is a WhatsApp group and a cupboard at the security desk. Reports are scattered, nobody matches them, and anyone can say 'that's mine'."

### 0:45–1:15 · The solution
"Lost & Found Detective is a live platform. Anyone can use it from their phone with no sign-up. Behind it, **five AI agents** work together: Intake, Matcher, Verifier, Notifier and Recovery." (Show the Home page's "Meet the agents".)

### 1:15–3:30 · Live demo (the real site, nothing scripted)
1. On your phone: **I lost something** → "Earphones case", describe it, pick **Library**, time window, submit.
   → "I get a private tracking link. No accounts, and my phone number is never public."
2. Switch to **Agent Control Room**: "Watch: the **Intake Agent** reads my description, the **Matcher** compares it with every found item, weighing appearance 50%, location 25% and time 25%. 86% match. The **Verifier** writes a quiz from details the finder saw but that are hidden from the public. The **Notifier** alerts both of us."
3. Show the **Board**: "The public only sees 'Found earphones · Library'. No photo, no details, so nobody can fake a claim."
4. Back on the tracking page: answer the 3 questions → **Verified** → the photo unlocks, the **Recovery Agent** gives a pickup plan and a **handoff code**.
5. Open the finder's tracking page (your friend's phone) → enter the code → **Returned 🎉** in the Control Room.

### 3:30–4:30 · Why it's different
- **Image intelligence**: Gemini vision reads photos (brand, colour, marks) and compares lost vs found photos.
- **Privacy by design**: identifying details are split off and used *only* to verify the owner.
- **Never breaks**: if the AI is slow or out of quota, every agent has a rule-based backup and says so in the Control Room.
- **Real stack**: Next.js on Vercel, Supabase Postgres + private photo storage, Gemini AI.

### 4:30–5:00 · Close
"It's live right now. Scan the QR code and report something. Our agents are waiting." (Last slide: QR + link.)

---
**If the AI is slow on stage:** keep talking through the Control Room; the steps appear as they finish (usually 5–20 s).
**If wifi dies:** use your phone's hotspot. The site works on mobile data.
