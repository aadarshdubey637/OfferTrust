import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWhileWaking } from "@/lib/server-config";

afterEach(() => vi.unstubAllGlobals());

describe("fetchWhileWaking (free-plan cold start)", () => {
  it("retries 502 until the API is up, then returns the real response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await fetchWhileWaking("http://api/x", {}, 10000);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry real errors such as a wrong password (401)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await fetchWhileWaking("http://api/x", {}, 10000);
    expect(res.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up after the wait budget and returns the last 502", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 502 })));
    const res = await fetchWhileWaking("http://api/x", {}, 0);
    expect(res.status).toBe(502);
  });
});
