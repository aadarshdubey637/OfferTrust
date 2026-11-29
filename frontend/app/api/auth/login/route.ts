import { NextResponse } from "next/server";
import { API_URL, SESSION_COOKIE, forwardedFor } from "@/lib/server-config";

// Exchanges credentials for a JWT and stores it in an httpOnly cookie, so scripts in the page can never read it.
export async function POST(req: Request) {
  const body = await req.text();
  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(forwardedFor(req) ? { "x-forwarded-for": forwardedFor(req)! } : {}),
      },
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      {
        error: { code: "API_UNAVAILABLE", message: "The OfferTrust service is unreachable. Please try again shortly." },
      },
      { status: 503 },
    );
  }
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) return NextResponse.json(data, { status: upstream.status });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, data.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.max(60, Number(data.expires_in) || 3600),
  });
  return res;
}
