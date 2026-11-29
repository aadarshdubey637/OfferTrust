// Server-only configuration. The browser never sees the backend URL or the access token.
const RAW = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000")
  .trim()
  .replace(/\/$/, "");
// Accept "my-api.onrender.com" or "https://my-api.onrender.com"; a bare host gets https (http for localhost / private hosts).
export const API_URL = /^https?:\/\//.test(RAW)
  ? RAW
  : `${/^(localhost|127\.|[^.]+(:\d+)?$)/.test(RAW) ? "http" : "https"}://${RAW}`;

/** Real caller IP (set by Render's edge) so API rate limits are per user, not per frontend server. */
export function forwardedFor(req: Request): string | null {
  const xff = req.headers.get("x-forwarded-for");
  return xff ? xff.split(",")[0].trim() : null;
}
export const SESSION_COOKIE = "ot_session";
