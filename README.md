# OfferTrust Verification Network — Backend

A neutral verification backend for recruitment offers: candidates upload offers, organizations confirm or issue them,
HR verifies **claims** (not documents) with candidate consent, and fraud is handled through evidence-backed investigations.
Backend only (FastAPI). The frontend is built separately against `/api/v1`.

**Design stance:** AI is advisory, issuer confirmation outranks document appearance, privacy by design, every decision is traceable,
and the system answers `UNKNOWN / PENDING / UNCONFIRMED / NEEDS_REVIEW` rather than fabricating verification.

## Quick start (local, no Docker)
```bash
cd backend
python -m venv .venv && .venv\Scripts\activate        # Windows (use source .venv/bin/activate elsewhere)
pip install -r requirements-dev.txt
alembic upgrade head                                   # defaults to SQLite at var/offertrust_dev.db
python scripts/seed_demo.py                            # optional demo data (development only)
uvicorn app.main:app --reload                          # Swagger: http://localhost:8000/docs
python -m pytest tests -q                              # 65 tests
```
Docker: `docker compose up --build` (Postgres + API, migrations run on start).
Demo logins (password `DemoPass!2026`): `priya@demo.offertrust.dev` (candidate), `rahul@acme.demo` (HR), `admin@acme.demo` (company admin),
`vera@globex.demo` (verifier HR), `reviewer1@offertrust.demo` / `reviewer2@offertrust.demo` (verification admins), `super@offertrust.demo`.

## Frontend (Next.js)
```bash
cd frontend && npm install && npm run dev      # http://localhost:3000 (backend must run on :8000; set API_URL otherwise)
npm run lint && npm run typecheck && npm run build
```
On Render the blueprint also creates `offertrust-web`; set its `API_URL` to the API service URL and the API's `FRONTEND_ORIGIN` to the web URL.

## Deploy to Render
See [DEPLOY.md](DEPLOY.md) for the full step-by-step guide (blueprint in `render.yaml`).

## For reviewers
See [EVALUATION.md](EVALUATION.md): run steps, demo accounts, requirement-to-evidence map and honest limitations.

## Documents
[PROJECT_PLAN](PROJECT_PLAN.md) · [ARCHITECTURE](ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [DATABASE_DESIGN](DATABASE_DESIGN.md) ·
[API_SPECIFICATION](API_SPECIFICATION.md) · [COMPETITIVE_RESEARCH](COMPETITIVE_RESEARCH.md) · [PROJECT_PROGRESS](PROJECT_PROGRESS.md)
