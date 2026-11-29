import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, describeError } from "@/lib/api/client";

function mockFetch(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  it("returns parsed JSON on success and calls the server-side proxy, never the backend directly", async () => {
    mockFetch(200, { ok: true });
    await expect(api.get("/offers", { limit: 5, q: "" })).resolves.toEqual({ ok: true });
    const url = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(url).toBe("/api/proxy/offers?limit=5"); // empty params are dropped
  });

  it("turns the backend error shape into an ApiError with code, message and request id", async () => {
    mockFetch(403, { error: { code: "ROLE_FORBIDDEN", message: "Nope", request_id: "abc123" } });
    const err = (await api.get("/admin/dashboard").catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 403, code: "ROLE_FORBIDDEN", message: "Nope", requestId: "abc123" });
  });

  it("reports network failures as status 0 with a friendly message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("fail"))),
    );
    const err = (await api.get("/me").catch((e) => e)) as ApiError;
    expect(err.status).toBe(0);
    expect(describeError(err)).toMatch(/network/i);
  });
});

describe("describeError", () => {
  it("hides server internals for 5xx and explains rate limits", () => {
    expect(describeError(new ApiError(500, "INTERNAL_ERROR", "stack trace here"))).not.toContain("stack");
    expect(describeError(new ApiError(429, "RATE_LIMITED", "x"))).toMatch(/too many/i);
  });
  it("handles unknown errors safely", () => {
    expect(describeError("boom")).toMatch(/unexpected/i);
  });
});
