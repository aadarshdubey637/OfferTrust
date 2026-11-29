# Frontend progress

**Status:** implemented and building. `npm run lint` → 0 errors (3 warnings); `npm run typecheck` clean; `npm run build` succeeds (all routes).
Smoke-tested against the live backend: login sets an httpOnly cookie, role pages redirect when signed out, proxy forwards `/me`, `/offers`, `/credentials`,
public credential + QR work. Playwright/component tests were NOT written; no visual/responsive review in real browsers was performed yet.

## Known gaps / backend limits
* No password reset, email verification or notification preferences (backend has none) — pages say "unavailable".
* No user-management screen (backend has no list-users endpoint). Placement-coordinator view is aggregate-only.
* Document preview: download only (backend serves attachments).
* Proactive candidate-initiated consent grant UI not built (request/approve flow is).
* Per-charts: compensation distribution for the public is intentionally not shown (privacy); candidates get k-anonymous benchmarks.

## Run
`cd frontend && npm install && npm run dev` (backend on :8000). Env: `API_URL` (server-only), `NEXT_PUBLIC_SHOW_DEMO=true` for demo quick-fill (dev only).
