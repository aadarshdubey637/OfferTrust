# Deploy OfferTrust on Render (about 15 minutes)

Two services plus a database, defined in `render.yaml`: **offertrust-db** (Postgres), **offertrust-api** (FastAPI, Docker), **offertrust-web** (Next.js).
The browser only talks to the web service. It forwards API calls server-side with the login cookie, so the token never reaches page JavaScript.

## Verified before you deploy
* The Alembic migration, the demo seed and the database-level append-only triggers were run on real PostgreSQL 16.
* The whole backend test suite passes on SQLite locally and on PostgreSQL 16 in CI.
* Frontend `typecheck`, `lint` (0 errors) and `build` pass.
* Not verified: the actual Render deploy (it needs your account).

## Step 1: push the code to GitHub
Render deploys from a GitHub repo. The folder already has git initialised (secrets are git-ignored: `backend/.env` and `frontend/.env.local` are never committed).
```bash
cd OneDrive/Desktop/Offettrust
git add -A && git commit -m "OfferTrust"
# create an EMPTY repo on github.com (no README), then:
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```
Before pushing, run `git status` and confirm no `.env` file is listed.

## Step 2: make the signing key
```bash
python backend/scripts/generate_signing_key.py
```
Copy the printed line. It signs credentials; keep it secret and never change it afterwards (old credentials would stop verifying).

## Step 3: create everything from the blueprint
1. render.com > **New +** > **Blueprint** > connect GitHub > pick the repo. Render reads `render.yaml` and shows 3 resources.
2. It asks for the values marked `sync: false`. Fill them like this (the two URLs are not known yet, put a placeholder and fix it in step 4):

| Service | Variable | Value |
|---|---|---|
| offertrust-api | `CREDENTIAL_SIGNING_KEY` | the key from step 2 |
| offertrust-api | `AI_PROVIDER_API_KEY` | your AI provider key, e.g. Groq (optional; leave empty to run without AI) |
| offertrust-api | `FRONTEND_ORIGIN` | placeholder `https://offertrust-web.onrender.com` |
| offertrust-api | `BACKEND_URL` | placeholder `https://offertrust-api.onrender.com` |
| offertrust-web | `API_URL` | placeholder `https://offertrust-api.onrender.com` |

3. Click **Apply**. The API image takes about 5 to 8 minutes the first time (it installs Tesseract OCR).

## Step 4: set the real URLs
When both services are live, open each one and copy its address (Render shows `https://<name>-xxxx.onrender.com` if the name was taken).
Update: `API_URL` on **offertrust-web** to the API address, `BACKEND_URL` and `FRONTEND_ORIGIN` on **offertrust-api** to the API and web addresses. Save; both redeploy.

## Step 5: check it works
* `https://<api>/health` returns `{"status":"ok"}` and `/ready` returns `{"status":"ready"}`.
* `https://<api>/docs` shows Swagger.
* Open `https://<web>/login`. With `SEED_DEMO=true` the login page shows demo chips (password `DemoPass!2026`): candidate `priya@demo.offertrust.dev`, HR `vera@globex.demo`, company admin `admin@acme.demo`, reviewer `reviewer1@offertrust.demo`.
* Click "Ask OfferBuddy". Without an AI key it still answers the quick chips from your data.

## Know these limits (free plan)
* **Cold starts:** free services sleep after 15 minutes idle; the first request then takes about 30 to 60 seconds. Open both URLs a minute before a demo.
* **Uploaded PDFs are not persistent.** The free plan has no disk, so files vanish on redeploy or restart (database rows stay, the files do not). For persistence use a paid plan and add a disk mounted at `/var/data` (`disk:` block in `render.yaml`).
* **Free Postgres expires after about 30 days.** Upgrade or export before then.
* **Demo accounts are public.** `SEED_DEMO=true` and `NEXT_PUBLIC_SHOW_DEMO=true` are for the hackathon demo only. For real use set both to `false`, and delete the demo users.
* The AI free tiers have daily request caps (Gemini free tier: HTTP 429 once used up); the assistant then falls back to quick answers. To use Groq (groq.com, free tier) set `AI_PROVIDER=groq`, `AI_MODEL=openai/gpt-oss-120b` and the Groq key. To use Grok (xAI) instead set on offertrust-api: `AI_PROVIDER=grok`, `AI_MODEL=grok-3-mini` and `AI_PROVIDER_API_KEY=<your xAI key>`.
* The rate limiter is in memory (per instance). Keep one instance.

## If something fails
* **API deploy fails at start:** open its Logs. A message "Unsafe configuration" names the missing variable (`CREDENTIAL_SIGNING_KEY` and `SECRET_KEY` are required in production).
* **Login says "service unreachable":** `API_URL` on the web service is wrong or the API is still waking up.
* **Web builds but pages show errors after login:** check the API Logs, and that `API_URL` has no trailing path (just the origin).
* **Re-seed or reset:** Render dashboard > offertrust-api > Shell, then `python scripts/seed_demo.py` (set `ENVIRONMENT=development` for that command).

## Run the same thing locally with Docker
```bash
cd backend && docker compose up --build        # API on :8000 with Postgres
```
