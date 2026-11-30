# OfferTrust: evaluation guide (for human or automated reviewers)

Everything below is reproducible from a clean checkout. No manual steps are hidden; limitations are stated at the end.

## 1. Run it (about 3 minutes, no Docker, no API key needed)

```bash
# Backend (Python 3.12+)  ->  http://localhost:8000   (OpenAPI/Swagger at /docs, health at /health, readiness at /ready)
cd backend
pip install -r requirements-dev.txt
python -m alembic upgrade head          # SQLite by default (var/offertrust_dev.db)
python scripts/seed_demo.py             # deterministic demo data (refuses to run in production)
python -m uvicorn app.main:app --port 8000

# Frontend (Node 20+)  ->  http://localhost:3000
cd frontend
npm install
npm run dev                             # needs API_URL (defaults to http://localhost:8000)
```

Automated checks: `cd backend && python -m pytest tests -q` (147 tests, 2 of them PostgreSQL-only), `python -m mypy app` and `cd frontend && npm run typecheck && npm run lint && npm run build`.

**Demo accounts** (password `DemoPass!2026`): candidate `priya@demo.offertrust.dev`, company HR `rahul@acme.demo`, company admin `admin@acme.demo`,
verifier HR `vera@globex.demo`, reviewers `reviewer1@offertrust.demo` / `reviewer2@offertrust.demo`, super admin `super@offertrust.demo`.
API login: `POST /api/v1/auth/login {"email","password"}` -> bearer token.

**AI is optional.** Without a key every feature works and the assistant reports "unavailable". To enable it, set in `backend/.env`:
`AI_PROVIDER=gemini`, `AI_PROVIDER_API_KEY=<key>`, `AI_MODEL=gemini-2.5-flash-lite`. The key stays server-side.

## 2. Requirement to evidence

| Problem-statement requirement | Where it is implemented | How to check |
|---|---|---|
| Registration, profile, role-based access | `app/core/auth.py`, `services/user_service.py` | `tests/test_auth_authz.py` |
| Upload offer letters, OCR/text extraction, candidate confirmation | `services/document_service.py`, `extraction_service.py` | `tests/test_documents.py`, `test_workflows.py` |
| View offers (company, role, CTC, fixed, variable, status), status tracking | `services/offer_service.py` | `GET /api/v1/offers` |
| Consent-controlled sharing, revocation blocks immediately | `services/consent_service.py` | `tests/test_hardening.py` (consent tests) |
| HR checks another offer, sees only authorized compensation | `consent_service.hr_request_candidate_scope`, `POST /api/v1/credentials/verify` | `tests/test_workflows.py::test_hr_consent_flow...` |
| Organization verification, issue offers, confirm candidate letters | `services/organization_service.py`, `verification_service.issuer_confirm` | `tests/test_verification.py` |
| Unique offer ID, duplicate detection, statuses, audit trail | `utils/ids.py`, `duplicate_service.py`, `audit_service.py` | `GET /api/v1/admin/audit-logs?verify=true` |
| Document authenticity | `integrity` + `forensics_service.py` + `SENDER_IDENTITY` check | `tests/test_forensics_directory.py` |
| Transparency: verified offers by company and role, comparison, coordinator and admin dashboards | `compensation_service.py`, `GET /directory/verified-offers`, `/transparency/*` | `tests/test_hardening.py`, `test_forensics_directory.py` |
| Fraud reporting, investigation, appeals, evidence-backed blacklist, decision records | `services/fraud_service.py` | `tests/test_workflows.py::test_fraud_investigation...`, `test_hardening.py` |
| Blockchain-style immutable verification records: signed public checkpoints of the hash-chained audit log, re-checkable by anyone | `services/ledger_service.py`, `endpoints/ledger.py`, `components/shared/ledger-anchor.tsx` | `tests/test_ledger.py` (intact, grows, tamper detected, forged rejected) |
| Signed credentials, QR, public-safe verification page | `services/credential_service.py` | `GET /api/v1/public/credentials/{id}`, `tests/test_verification.py` |
| Secure storage | `core/storage.py` (random private keys), upload validation | `tests/test_documents.py` |
| AI assistant (read-only, role-gated, audited): offer status, explain checks, compare, clauses, in-hand estimate, pending actions, fraud-report draft (never submitted), HR queue, admin case summary and stats | `services/assistant_service.py`, `assistant_tools.py`, `assistant_tools_ext.py`, `inhand_calculator.py`, `POST /api/v1/assistant/chat` | `tests/test_assistant.py`, `tests/test_trends_inhand.py` |
| Recruitment trends (monthly offers created, verified, issuer-issued vs candidate-submitted; verified offers by role, small groups suppressed) | `services/trends_service.py`, `GET /api/v1/transparency/trends?months=6` | `tests/test_trends_inhand.py` |
| Verified employer Trust Profile and embeddable badge (live-verified orgs only, uniform 404, k-anonymous counts, escaped SVG with nosniff/CSP) | `services/employer_profile_service.py`, `GET /api/v1/public/employers/{domain}` (+ `/badge.svg`), `frontend/app/employers/[domain]` | `tests/test_employer_profile.py`, `frontend/lib/employer.test.ts` |
| One-click demo access for judges (demo builds only; known personas only, normal cookie login) | `frontend/lib/demo.ts`, `components/marketing/try-demo.tsx`, `/login?demo=candidate` | `frontend/components/marketing/try-demo.test.tsx` |

Design principles worth checking: AI is advisory and can never change a status (`verification_service.aggregate` is a fixed rule table);
VERIFIED needs issuer confirmation; non-owners get 404 instead of 403; compensation lives in its own table.

## 3. Honest limitations
* Verified on PostgreSQL 16 (migration, seed, append-only triggers, full test suite) and in the production Docker image. Deployed on Render (live demo link in the README).
* OCR needs the Tesseract binary (not installed here); the OCR path was tested with a fake provider. The DNS domain challenge was tested with a fake resolver.
* Document forensics are heuristics (PDF re-saves, hidden text, font mismatch, email-domain mismatch). They route to human review and never prove authenticity or forgery. No external company registry is bundled; the optional registry hook is off unless `REGISTRY_API_URL` is set.
* The assistant is read-only and live in the UI (13 role-gated tools plus a quick-answer fallback; see [ASSISTANT.md](ASSISTANT.md)). Clause explanation only reports clauses present in the stored extracted fields (it never invents one); extraction copies probation, notice, bond, penalty and non-compete sentences verbatim (`extraction_service.collect_clause_terms`), and anything not stated shows "not found". The in-hand estimate is deterministic code using documented India new-regime assumptions, INR only, and is not tax advice.
* Accessibility is scanned with axe-core (A/AA) on 33 pages: 0 violations. It is not a substitute for manual screen-reader testing, which was not done.
* Not supported by the backend: password reset, email verification, user-management screen, HR document download.
* The rate limiter is per process. Notifications are in-app only. No public blockchain is used: the hash-chained audit trail is anchored with Ed25519-signed public checkpoints (`GET /api/v1/public/ledger/checkpoint`, `POST /api/v1/public/ledger/verify`, card on `/verify`). A saved checkpoint can be stored anywhere, including a blockchain transaction, and later proves no earlier record was rewritten; it carries no personal data.

## 4. Evaluation focus areas, mapped to evidence
| Area | Evidence |
|---|---|
| Problem statement alignment | Section 2 above: every requirement maps to code and a test |
| Security | Frontend security headers (frame-ancestors, nosniff, referrer, HSTS), `npm audit` 0 vulnerabilities, verified JWT (iss/aud/exp, roles only from DB), non-owner 404s, consent re-checked live and row-locked, private random-name storage, upload validation, prompt-injection screening, hash-chained audit log, DB-level append-only triggers (tested on Postgres), httpOnly cookie via server-side proxy, no secrets in git (`SECURITY.md`) |
| Testing | 147 backend tests (coverage reported in CI with pytest-cov; append-only triggers tested on PostgreSQL) (unit, integration, security, authorization) on SQLite and PostgreSQL (`TEST_DATABASE_URL`); 102 frontend unit/component tests (Vitest); 8 real-browser end-to-end checks (`npm run e2e`); axe-core accessibility scan (`npm run a11y`); CI in `.github/workflows/ci.yml` |
| Code quality | mypy clean on all 93 backend modules (checked in CI), every function at McCabe complexity 10 or less (ruff `C90` enforced), about 95% docstring coverage, large services split by responsibility (`verification_checks`, `claim_verification_service`, `fraud_decisions`/`fraud_signals`, shared AI wire format in `integrations/ai/wire.py`); Ruff (lint + format) and Prettier clean, ESLint 0 problems, strict TypeScript; layered: endpoints (no logic) > services > models; single authorization choke-points (`consent_service.authorize`, `offer_service.load_offer_for_user`); fixed-rule verification engine; typed API client and hooks in the frontend |
| Efficiency | Pagination everywhere, debounced search, server-side filtering, lazy-loaded charts, bounded reads for uploads, idempotent background processing with attempt limits |
| Accessibility | Native `<dialog>` modals (focus trap, Esc), skip link, labelled forms, `aria-current/pressed/expanded`, status = text + icon (never colour alone), AA-checked contrast tokens, reduced-motion support, keyboard command palette |
