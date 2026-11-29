import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Optimistic gate only: unauthenticated visitors are sent to /login. Real authorization is enforced by the backend.
export function proxy(req: NextRequest) {
  if (!req.cookies.get("ot_session")) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/candidate/:path*",
    "/hr/:path*",
    "/company/:path*",
    "/admin/:path*",
    "/coordinator/:path*",
    "/account/:path*",
  ],
};
