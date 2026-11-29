import { describe, expect, it } from "vitest";
import { parseCheckpoint } from "./ledger-anchor";

describe("parseCheckpoint", () => {
  const cp = {
    sequence: 7,
    head_hash: "a".repeat(64),
    anchored_at: "2026-11-29T00:00:00",
    key_id: "k1",
    signature: "c2ln",
  };

  it("accepts a complete checkpoint", () => {
    expect(parseCheckpoint(JSON.stringify(cp))).toEqual(cp);
  });

  it("rejects malformed or incomplete input", () => {
    expect(parseCheckpoint("not json")).toBeNull();
    expect(parseCheckpoint(JSON.stringify({ ...cp, sequence: "7" }))).toBeNull();
    expect(parseCheckpoint(JSON.stringify({ head_hash: cp.head_hash }))).toBeNull();
  });
});
