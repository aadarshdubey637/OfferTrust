# OfferTrust web (Next.js 16)

Candidate, HR, company, admin and coordinator workspaces plus the public credential check page.
The browser talks only to this app; `/api/proxy/*` forwards to the FastAPI backend with the httpOnly session cookie.

```bash
npm install
npm run dev          # http://localhost:3000  (API_URL defaults to http://localhost:8000)
npm run typecheck && npm run lint && npm run build
```
Env: `API_URL` (server-side), `NEXT_PUBLIC_SHOW_DEMO=true` to show demo-account buttons on the login page. See `.env.example`.
Design notes: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). API map: [API_INTEGRATION_MAP.md](API_INTEGRATION_MAP.md).
