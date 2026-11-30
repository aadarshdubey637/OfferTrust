# OfferTrust

**Trust every offer. Verify every opportunity.**
A verification network for recruitment offers: candidates upload offers, companies confirm or issue them, HR verifies *claims* (not documents) with candidate consent, and fraud is handled through evidence-backed investigations with appeals.

| | |
|---|---|
| **Live demo** | https://offertrust-web.onrender.com (API docs: https://offertrust-api-912r.onrender.com/docs) |
| **Demo login** | password `DemoPass!2026`: candidate `priya@demo.offertrust.dev` · HR verifier `vera@globex.demo` · company admin `admin@acme.demo` · reviewer `reviewer1@offertrust.demo` |
| **For reviewers** | [EVALUATION.md](EVALUATION.md) (requirement-to-evidence map, honest limitations) |

> The free Render plan sleeps after 15 idle minutes; the first page load can take up to a minute.

## Screenshots
| | |
|---|---|
| ![Landing](docs/screenshots/01-landing.png) **Landing** | ![Candidate dashboard](docs/screenshots/03-candidate-dashboard.png) **Candidate dashboard** |
| ![Verification checks](docs/screenshots/05-verification-checks.png) **Explainable verification checks** | ![Passport](docs/screenshots/06-credential-passport.png) **Signed Verification Passport** |
| ![Consent](docs/screenshots/07-consent-center.png) **Consent center** | ![HR result](docs/screenshots/12-hr-verify-result.png) **HR verifies a credential; pay hidden without consent** |
| ![Assistant](docs/screenshots/09-assistant.png) **OfferBuddy assistant** | ![Public verify](docs/screenshots/10-public-verify.png) **Public check page (no private data)** |
| ![Company](docs/screenshots/13-company-dashboard.png) **Company workspace** | ![Investigation](docs/screenshots/15-investigation.png) **Investigation workspace** |
| ![Directory](docs/screenshots/08-verified-offers-directory.png) **Verified offers directory** | ![Audit](docs/screenshots/16-audit-chain.png) **Hash-chained audit trail** |

More in [docs/screenshots](docs/screenshots).

## What it does
- **Candidates:** upload offer PDFs, review and correct extracted fields (originals are preserved), track status (offered, accepted, declined, withdrawn, joined), compare offers, and control exactly what HR can see (approve, narrow, revoke; revocation blocks access immediately), or grant access themselves to a named recruiter for chosen fields and a fixed duration. Each offer shows a one-glance trust summary (checks passed / need review / failed and what to look at first) and a printable verification report.
- **Companies:** register and verify the organization (DNS challenge plus reviewer), issue signed offers, confirm or deny candidate-submitted letters, amend or withdraw with full history.
- **HR:** verify a credential in seconds, ask for consent per offer or across all of a candidate's offers ("do they hold another offer?"), and see only the authorized claims.
- **Verification engine:** 13 separate, explainable checks (issuer identity, issuer confirmation, document integrity, duplicates, consistency, document forensics, sender identity, flags and more) feed a fixed rule table. **AI never decides.** VERIFIED requires a verified issuer's confirmation.
- **Credentials:** Ed25519-signed Verification Passports with QR, live revocation and expiry, and a public-safe check page.
- **Fraud and accountability:** reports, evidence, investigations, human decisions, appeals reviewed by a different admin, and evidence-backed flags on users, organizations, offers and contacts (never public, with review dates).
- **Transparency:** verified-offers directory by company and role, compensation comparison and k-anonymous benchmarks, coordinator and admin dashboards. Aggregates only; small groups are hidden.
- **Role dashboards:** candidate (verification progress ring, offers by status, trust timeline, quick actions), HR (request history, consent funnel, inline credential check in a drawer), company (lifecycle and verification charts, review drawer for candidate-submitted offers), admin (review workload, oldest pending items, open investigations, audit-chain status).
- **Tamper-evident ledger (blockchain-style anchoring):** anyone can fetch an Ed25519-signed checkpoint of the hash-chained audit log, keep it anywhere (even on a blockchain) and later verify that no earlier record was edited or deleted. No personal data is published.
- **Scam Check (no login):** drop an offer-letter PDF on the landing page and see scam warning signs instantly; nothing is stored.
- **Recruitment trends:** monthly offers created and verified, issuer-issued vs candidate-submitted, verified offers by role (k-anonymous).
- **OfferBuddy assistant:** read-only, role-aware chat (Groq, Gemini, Grok or Anthropic; optional). It explains verification results, compares offers, explains probation/notice/bond clauses found in the letter, estimates in-hand pay with deterministic code, lists what needs attention and drafts (never submits) a fraud report; HR and admins get queue, case-summary and stats tools. Answers in Hindi and English, falls back to templated answers without an AI key, and cannot change anything. Details: [ASSISTANT.md](ASSISTANT.md).
- **Employer Trust Profile and badge:** a public page per verified employer (`/employers/{domain}`) with verification dates and k-anonymous activity ranges, plus an embeddable SVG badge (`/api/v1/public/employers/{domain}/badge.svg`) that disappears when verification lapses. No people, pay or flags.
- **One-click demo (demo deployments only):** "Try it live" buttons on the landing page and `/login?demo=candidate|hr|company|admin` sign straight into a seeded account through the normal cookie login.

## Architecture
```
Browser -> Next.js 16 (web) --server-side proxy, httpOnly cookie--> FastAPI (api) -> PostgreSQL
                                                                      |
                                                      services (all business rules) · private file storage
                                                      Ed25519 keystore · hash-chained audit log · optional AI provider
```
Modular monolith, layered: endpoints (no logic) > services > models. Details: [ARCHITECTURE.md](ARCHITECTURE.md), [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [API_SPECIFICATION.md](API_SPECIFICATION.md), [SECURITY.md](SECURITY.md).

**Security highlights:** verified JWT (issuer, audience, expiry; roles read only from the database), non-owners get 404, consent re-checked live under row locks, private random-name file storage, strict PDF validation, prompt-injection screening, hash-chained audit with database-level append-only triggers, and the token never reaches browser JavaScript.

## Run locally (no Docker, no API key needed)
```bash
# Backend (Python 3.12+)                                        -> http://localhost:8000/docs
cd backend
pip install -r requirements-dev.txt
python -m alembic upgrade head                                  # SQLite by default
python scripts/seed_demo.py                                     # demo data (refuses production)
python -m uvicorn app.main:app --port 8000

# Frontend (Node 20+)                                           -> http://localhost:3000
cd frontend && npm install && npm run dev
```
Optional AI: copy `backend/.env.example` to `backend/.env` and set `AI_PROVIDER=gemini` (or `grok`, or `anthropic`) and `AI_PROVIDER_API_KEY=...`. Free-tier quotas can run out; the assistant then falls back to templated quick answers. With Docker: `cd backend && docker compose up --build`.

## Tests
```bash
cd backend && python -m pytest tests -q          # 147 tests (2 PostgreSQL-only); set TEST_DATABASE_URL=postgresql+psycopg://... to run on PostgreSQL
cd backend && ruff check app tests scripts && ruff format --check app tests scripts && python -m mypy app
cd backend && python -m pytest tests -q --cov=app   # coverage report (pytest-cov)

cd frontend && npm test                           # 102 unit/component tests (Vitest)
cd frontend && npm run typecheck && npm run lint && npm run build

# real-browser checks (API + web running, demo data seeded; set CHROME_PATH if Chrome is not found)
cd frontend && npm run e2e                        # 8 end-to-end workflow checks
cd frontend && npm run a11y                       # axe-core WCAG 2.x A/AA scan of 33 pages: 0 violations
cd frontend && npm run a11y:mobile                # same scan at 375px, also fails pages that scroll sideways
```
The backend suite passes on SQLite and PostgreSQL 16. CI (`.github/workflows/ci.yml`) runs the backend suite on Postgres plus frontend typecheck, lint, unit tests and build.

## Deploy
Render Blueprint (`render.yaml`): Postgres + API (Docker) + web. Step by step in [DEPLOY.md](DEPLOY.md).

## Known limitations
Free-plan uploads are not persistent; the rate limiter is per instance; no MFA, password reset or email verification; OCR needs Tesseract (the Docker image includes it; the OCR path was tested with a fake provider); document forensics are heuristics that route to human review, never proof; credentials are informational, not legal certificates. Full list in [EVALUATION.md](EVALUATION.md).
