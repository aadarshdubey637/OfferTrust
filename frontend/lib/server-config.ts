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

const WAKING = new Set([502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch() that rides out a cold start: while the API instance is waking up Render's edge answers 502/503/504 (or the
 * connection fails). Retry for up to ~`maxWaitMs`, then give up. Only use for idempotent calls or a login (no side effects
 * happen before the API is up). Returns the last response, or throws if the network never worked.
 */
export async function fetchWhileWaking(url: string, init: RequestInit, maxWaitMs = 45000): Promise<Response> {
  const start = Date.now();
  let lastError: unknown;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, init);
      if (!WAKING.has(res.status) || Date.now() - start > maxWaitMs) return res;
    } catch (e) {
      lastError = e;
      if (Date.now() - start > maxWaitMs) throw lastError;
    }
    await sleep(Math.min(1500 + attempt * 1000, 5000));
  }
}
