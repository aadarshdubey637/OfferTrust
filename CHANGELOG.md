# Changelog

## Final submission (2026-11-29)

### Added
- **"Check an employer" on the landing page:** type a website, URL or recruiter email and open that company's public Trust Profile (domain is validated client-side; English and Hindi).
- **Public Scam Check on the landing page:** upload an offer-letter PDF without signing in; red flags for fee demands, WhatsApp/Telegram hiring, urgency, bank/ID requests, free-mail contacts and PDF editing traces (`POST /api/v1/public/scam-check`). The file is screened in memory and never stored; rate-limited; guidance only, never a "safe" verdict. English and Hindi.
- **Employer Trust Profile:** `GET /api/v1/public/employers/{domain}` (live-verified orgs only, uniform 404 otherwise, rate-limited, bucketed counts) and an embeddable `badge.svg` (XML-escaped name, `nosniff`, restrictive CSP, 1 h cache); public page `/employers/[domain]` with copyable embed code, English and Hindi.
- **One-click demo:** demo chips now sign in directly; `/login?demo=…` auto-signs in once (known personas only); "Try it live — no signup" row under the landing hero. Only when `NEXT_PUBLIC_SHOW_DEMO=true`.
- **Tamper-evident ledger (blockchain-style anchoring):** Ed25519-signed public checkpoints of the hash-chained audit log; anyone can re-check a saved checkpoint (`/api/v1/public/ledger/*`, card on `/verify`).
- **Recruitment trends:** `GET /api/v1/transparency/trends` and a trends chart on the analytics pages (aggregates only, small groups suppressed).
- **OfferBuddy tools:** offer details, clause explainer, deterministic in-hand estimate (INR, new regime, documented assumptions), pending actions, fraud-report draft (never submitted), HR verification queue and offer status, admin case summary, similar cases and fraud stats.
- **Extraction:** probation, notice, bond, penalty and non-compete sentences are copied verbatim into `offer_terms`.
- **Candidate grant access:** a candidate can share chosen fields with a named recruiter for 1, 7 or 30 days.
- **Trust summary and printable report:** each offer shows checks passed / need review / failed and what to read first; the verification report prints or saves as PDF.
- **Dashboards:** candidate (progress ring, status donut, trust timeline, quick actions), HR (request history, consent funnel, inline credential check), company (lifecycle and verification charts, review drawer), admin (workload, oldest pending, open investigations, audit-chain badge).
- Route-level error boundaries (`app/error.tsx`, `app/global-error.tsx`).
- **Warm visual redesign across the whole app:** cream canvas and light sidebar with uppercase section labels, deep-green hero panels with a stat strip on every role dashboard, serif display headings (DM Serif Display via `next/font`), amber eyebrow labels on every card, CTC bars, offer-status stepper, verification check list and "who can see what" consent indicators on the candidate dashboard; landing, sign-in and public verify pages in the same language. Every new colour pair is AA-checked (ratios noted in `globals.css`).

### Changed (code quality, no behaviour change)
- Backend: mypy clean (checked in CI), McCabe complexity at most 10 everywhere (ruff `C90`), about 95% docstring coverage; large services split by responsibility (verification checks, claim verification, fraud decisions and signals, extraction rules, offer lifecycle, credential signing, AI wire format).
- Frontend: legacy CSS shims removed; oversized pages and components split into focused files; shared hooks (`useDebouncedValue`); colours come only from design tokens.

### Verified
- Backend 117 tests (SQLite locally, PostgreSQL 16 in CI), ruff and mypy clean.
- Frontend 56 unit tests, typecheck, lint and production build clean; 8/8 end-to-end browser checks; axe-core A/AA scan with 0 violations.

## Earlier
- Initial platform: offer upload and extraction, 13-check verification engine, signed credentials, consent vault, fraud workflow with appeals, hash-chained audit log, transparency directory and benchmarks, role dashboards, OfferBuddy assistant, Render deployment.
