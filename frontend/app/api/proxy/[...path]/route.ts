import { cookies } from "next/headers";
import { API_URL, SESSION_COOKIE, fetchWhileWaking, forwardedFor } from "@/lib/server-config";

// Backend-for-frontend: attaches the session token server-side and forwards to the FastAPI backend.
// Authorization stays the backend's job; this layer only keeps the token out of browser JavaScript.
const FORWARD_REQ = ["content-type", "accept", "x-request-id"];
const FORWARD_RES = ["content-type", "content-disposition", "cache-control", "x-request-id", "retry-after"];

async function handler(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  const target = `${API_URL}/api/v1/${path.map(encodeURIComponent).join("/")}${url.search}`;
  const headers = new Headers();
  for (const h of FORWARD_REQ) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  const ip = forwardedFor(req);
  if (ip) headers.set("x-forwarded-for", ip);
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) headers.set("authorization", `Bearer ${token}`);

  const hasBody = !["GET", "HEAD"].includes(req.method);
  try {
    const send = hasBody ? fetch : fetchWhileWaking; // never replay a request that carries a body
    const upstream = await send(target, {
      method: req.method,
      headers,
      body: hasBody ? req.body : undefined,
      // @ts-expect-error duplex is required for streaming request bodies in Node
      duplex: hasBody ? "half" : undefined,
      cache: "no-store",
      redirect: "manual",
    });
    const out = new Headers();
    for (const h of FORWARD_RES) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch {
    return Response.json(
      {
        error: { code: "API_UNAVAILABLE", message: "The OfferTrust service is unreachable. Please try again shortly." },
      },
      { status: 503 },
    );
  }
}

export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };
