# Putting Lost & Found Detective online (about 15 minutes)

You only click and paste here. No coding. Keep this page open and go top to bottom.
**Never paste any key into a chat, a slide or GitHub.** Keys only go into Vercel (step 4).

---

## 1. Supabase: the database (5 min)

1. Go to **https://supabase.com** → **Start your project** → sign in with GitHub.
2. **New project**
   - Name: `lost-found-detective`
   - Database password: click **Generate a password** (you won't need it again)
   - Region: **South Asia (Mumbai)**
   - Click **Create new project** and wait ~2 minutes until it's ready.
3. Left sidebar → **SQL Editor** → **New query**.
4. Open the file `supabase/schema.sql` from the project on GitHub, copy **everything**, paste it into the editor and press **Run**.
   You should see "Success. No rows returned".
5. Left sidebar → **Project Settings** (gear icon) → **Data API** (or **API**):
   - Copy the **Project URL** (looks like `https://abcd1234.supabase.co`) → this is `SUPABASE_URL`.
   - Go to **API Keys**: copy the **service_role** key (click "Reveal"), or if you only see new-style keys, the **Secret key** (`sb_secret_…`) → this is `SUPABASE_SERVICE_ROLE_KEY`.
   - ⚠️ Not the "anon"/"publishable" key.

## 2. Gemini: the AI (2 min)

1. Go to **https://aistudio.google.com/apikey** and sign in with Gmail.
2. **Create API key** → copy it → this is `GEMINI_API_KEY`.

## 3. GitHub: the code

The code is already in your repo `lost-found-detective` (Claude pushed it). Nothing to do.

## 4. Vercel: the website (5 min)

1. Go to **https://vercel.com** → sign in with GitHub.
2. **Add New… → Project** → find `lost-found-detective` → **Import**.
   (If it isn't listed: click "Adjust GitHub App Permissions" and allow the repo.)
3. Open **Environment Variables** and add these three (Name → Value):

   | Name | Value |
   |---|---|
   | `GEMINI_API_KEY` | your Gemini key from step 2 |
   | `SUPABASE_URL` | the Project URL from step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | the service_role / Secret key from step 1 |

4. Click **Deploy**. After ~1 minute you get a link like `https://lost-found-detective.vercel.app`. That's your platform! 🎉

## 5. Check it works (3 min)

1. Open the link on your phone. The home page should **not** show the warning "The AI key isn't configured".
2. Open **Agent Control Room** in another tab.
3. Report a **found** item with a photo, then a **lost** item describing the same thing at the same place.
4. Within ~20 seconds the Control Room shows Intake → Matcher → Verifier → Notifier, **without** "rule-based" tags. That means the AI is live.

### If something goes wrong
- **"rule-based" tags everywhere** → the Gemini key is wrong or missing. Vercel → your project → Settings → Environment Variables → fix it → Deployments → ⋯ → **Redeploy**.
- **"Something went wrong" when submitting** → Supabase URL/key wrong, or step 1.4 (SQL) wasn't run. Fix, then Redeploy.
- **Gemini says quota exceeded** → the site keeps working on its rule-based backup automatically. You can create a second key in AI Studio and swap it in.

## Changing campus places
The place list lives in `lib/campus.ts`. Ask Claude to change it to your college's real buildings (it also has a "nearby" table used for scoring).
