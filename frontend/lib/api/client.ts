export class ApiError extends Error {
  status: number;
  code: string;
  requestId?: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, requestId?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;
interface Opts {
  query?: Query;
  body?: unknown;
  form?: FormData;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const BASE = "/api/proxy";

function qs(q?: Query) {
  if (!q) return "";
  const p = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}

export async function request<T>(method: string, path: string, opts: Opts = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 30000);
  opts.signal?.addEventListener("abort", () => ctrl.abort());
  const headers: Record<string, string> = { "x-request-id": crypto.randomUUID().replace(/-/g, "") };
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}${qs(opts.query)}`, {
      method,
      headers,
      body,
      signal: ctrl.signal,
      credentials: "same-origin",
    });
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    throw new ApiError(
      0,
      aborted ? "TIMEOUT" : "NETWORK_ERROR",
      aborted ? "The request timed out." : "Network error. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    const err = data?.error;
    if (
      res.status === 401 &&
      typeof window !== "undefined" &&
      !path.startsWith("/auth/") &&
      !window.location.pathname.startsWith("/verify")
    ) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears cached user data after the session expires
      window.location.href = `/login?expired=1&next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiError(
      res.status,
      err?.code ?? "ERROR",
      err?.message ?? `Request failed (${res.status})`,
      err?.request_id,
      err?.details,
    );
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, { body }),
  upload: <T>(path: string, form: FormData) => request<T>("POST", path, { form, timeoutMs: 120000 }),
};

export function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return e.message;
    if (e.status === 403) return e.message || "You don't have permission to do that.";
    if (e.status === 429) return "Too many requests. Please wait a moment and try again.";
    if (e.status >= 500) return "Something went wrong on our side. Please try again.";
    return e.message;
  }
  return "Unexpected error. Please try again.";
}
