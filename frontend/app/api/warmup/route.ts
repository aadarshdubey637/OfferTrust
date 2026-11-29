import { NextResponse } from "next/server";
import { API_URL, fetchWhileWaking } from "@/lib/server-config";

// Wakes the (free-plan) API instance. Returns nothing sensitive.
export async function GET() {
  try {
    const res = await fetchWhileWaking(`${API_URL}/health`, { cache: "no-store" }, 60000);
    return NextResponse.json({ ok: res.ok });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
