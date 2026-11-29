# Project progress

**Status: complete and deployed** (https://offertrust-web.onrender.com). Backend: 94 tests passing on SQLite and PostgreSQL 16. Frontend: typecheck, lint (0 errors) and build pass.

## Delivered
* Backend phases 1 to 11: auth and roles, organizations, offers and lifecycle, secure document pipeline, 13-check verification engine, signed credentials, consent vault, cross-company verification API, fraud, investigations, appeals and flags, audit chain, rate limiting, Docker, Alembic.
* Later additions: document forensics and sender-identity checks, verified-offers directory, candidate-wide consent, user and organization flags, OfferBuddy assistant (read-only, role-gated, audited, Gemini optional, templated fallback).
* Frontend: all role workspaces, public verification page, command palette, assistant panel, redesigned tokens and shell.
* Deployment: Render Blueprint (Postgres, API, web), verified locally on PostgreSQL and in the production Docker image.

## Not done or not verified
* No automated frontend tests; no automated accessibility scan; mobile layouts not checked on every page.
* Assistant: remaining tools (clause explanation, in-hand estimate, pending actions, fraud-report draft, HR and admin tools) are not built. OCR and the registry lookup were tested with fakes only.
* No candidate-initiated "grant access" screen (the request and approve flow exists).
* Backend limits: no password reset, MFA or email verification; per-instance rate limiter; free-plan uploads are not persistent.
