# Frontend plan

Next.js 16 (App Router) + TypeScript (strict) + Tailwind v4 + TanStack Query + React Hook Form + Zod + Recharts + Framer Motion + Sonner + lucide-react.
Backend (FastAPI) is the source of truth; no mock data anywhere.

**Auth architecture (decision):** the browser never sees the JWT. `/api/auth/login` exchanges credentials and sets an httpOnly, SameSite=Lax cookie;
`/api/proxy/[...path]` (a backend-for-frontend route handler) attaches the token server-side and forwards to `API_URL`. `proxy.ts` redirects
unauthenticated visitors away from role areas (optimistic only); roles come from `GET /me` and the backend authorizes every call.

Routes: `/` landing · `/login` `/register` `/forgot-password` · `/verify` `/verify/[id]` (public) · `/candidate/*` · `/hr/*` · `/company/*` ·
`/admin/*` · `/coordinator/dashboard` · `/account/{notifications,profile}`.
Layout: `components/{ui,shared,layout,brand,marketing,auth}`, `lib/{api,hooks,format,navigation}`.
