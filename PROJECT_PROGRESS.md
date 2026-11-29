# Project progress

## Status: backend complete and tested (75 tests, all passing on SQLite; run `python -m pytest tests -q` in `backend/`)

Completed phases: 1–11 (see PROJECT_PLAN.md). Alembic migration `0001` creates the full schema (applies cleanly on SQLite, `alembic check` clean).
Demo seed verified (`scripts/seed_demo.py`, refuses production). All five acceptance workflows (candidate, company, HR, verification, fraud) are covered by tests.

## Not verified in this environment (be honest)
* PostgreSQL: migration + append-only triggers were **not executed** (Docker daemon unavailable). Run `docker compose up --build` once to confirm.
* Docker image build and the Render deploy were **not executed**; config follows Render's blueprint spec.
* Tesseract OCR path tested with a fake OCR provider only; real Anthropic calls untested (fake provider in tests).
* DNS domain challenge tested with a fake resolver.

## Problem-statement coverage
Candidate portal, HR/company portal, verification system, transparency dashboard (aggregates + coordinator view), fraud reporting, investigation,
appeals, evidence-backed flags on **users, organizations, offers and contacts** (human decision only, review dates, renewal, appeal), and the
candidate-wide consent check ("does this candidate hold another offer?" via `POST /hr/candidate-consent-requests`) are all implemented and tested.

## Known gaps
* HR cannot download documents even with `VIEW_DOCUMENT` (requests for it are rejected on purpose).
* In-app notifications only; rate limiter in-process; no MFA. Blockchain is intentionally not used (Ed25519 + hash-chained audit instead).

## Next actions
1. Run the compose stack / Render deploy and fix anything Postgres-specific.  2. Redis rate limiting & job queue.  3. Frontend.

## Added later
* **Document forensics** (`DOCUMENT_FORENSICS` check): PDF re-save/editing-tool, hidden white text, tiny text, image over figures, mismatched figure font. Heuristic only; routes to human review, never proof.
* **Sender identity** (`SENDER_IDENTITY` check): letter's HR email domain vs the organization's verified domain, free-mail detection, and an OPTIONAL external registry lookup (`REGISTRY_API_URL`; off by default, reported as NOT_CONFIGURED, tested with a fake provider only).
* **Verified offers directory**: `GET /directory/verified-offers` + candidate/HR pages. Groups of fewer than 2 are hidden; compensation range needs 5+ samples.
