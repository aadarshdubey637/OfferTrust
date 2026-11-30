import { describe, expect, it } from "vitest";
import { normalizeDomain } from "./employer";

describe("normalizeDomain", () => {
  it("accepts domains, URLs and email addresses", () => {
    expect(normalizeDomain("acme.demo")).toBe("acme.demo");
    expect(normalizeDomain("https://www.Acme.com/careers?x=1")).toBe("acme.com");
    expect(normalizeDomain("hr@globex.demo")).toBe("globex.demo");
  });

  it("rejects anything that is not a hostname", () => {
    for (const bad of ["", "acme", "a b.com", "../../etc", "javascript:alert(1)", "<script>.com"]) {
      expect(normalizeDomain(bad)).toBeNull();
    }
  });
});
