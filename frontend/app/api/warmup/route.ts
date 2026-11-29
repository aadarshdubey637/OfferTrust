import { NextResponse } from "next/server";
import { API_URL, fetchWhileWaking } from "@/lib/server-config";

/**
 * Wakes the (free-plan) API instance. Returns nothing sensitive.
 * Answers within ~25 s so uptime pingers with a 30 s timeout (e.g. cron-job.org) never fail:
 * the wake-up request has already reached the API, which keeps starting even if we stop waiting.
 */
export async function GET() {
  try {
    const res = await fetchWhileWaking(`${API_URL}/health`, { cache: "no-store" }, 25000);
    return NextResponse.json({ ok: res.ok, waking: !res.ok });
  } catch {
    return NextResponse.json({ ok: false, waking: true });
  }
}
