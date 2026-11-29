import { describe, expect, it } from "vitest";
import type { Check, Compensation, Consent, Offer } from "@/lib/api/types";
import {
  activeGrants,
  checkOutcome,
  ctcCaption,
  formatLpa,
  heroSentence,
  isWarningType,
  keyChecks,
  offerCounts,
  sharedFields,
  splitCtc,
  stepperFor,
} from "@/lib/candidate-dashboard";

const comp = (c: Partial<Compensation>): Compensation => ({
  currency: "INR",
  annual_ctc: null,
  fixed_compensation: null,
  variable_compensation: null,
  bonus: null,
  benefits: null,
  ...c,
});

describe("LPA formatting and CTC split", () => {
  it("formats lakhs", () => {
    expect(formatLpa(840000)).toBe("8.4");
    expect(formatLpa(1200000)).toBe("12");
    expect(formatLpa(null)).toBe("—");
  });
  it("splits only with real figures", () => {
    expect(splitCtc(null)).toBeNull();
    expect(splitCtc(comp({}))).toBeNull();
    expect(splitCtc(comp({ annual_ctc: 840000, fixed_compensation: 660000 }))).toEqual({
      total: 840000,
      fixed: 660000,
      variable: 180000,
    });
    expect(splitCtc(comp({ annual_ctc: 500000 }))).toEqual({ total: 500000, fixed: null, variable: null });
    expect(splitCtc(comp({ fixed_compensation: 600000, variable_compensation: 100000 }))?.total).toBe(700000);
  });
  it("captions", () => {
    expect(ctcCaption({ total: 840000, fixed: 660000, variable: 180000 })).toBe("8.4 LPA · 6.6 + 1.8");
    expect(ctcCaption({ total: 500000, fixed: null, variable: null })).toBe("5 LPA");
    expect(ctcCaption(null)).toBe("—");
  });
});

const offer = (v: string, l = "OFFERED") => ({ verification_status: v, current_offer_status: l }) as unknown as Offer;

describe("counts and hero sentence", () => {
  it("buckets each offer once", () => {
    const c = offerCounts([
      offer("VERIFIED"),
      offer("PENDING"),
      offer("NEEDS_REVIEW"),
      offer("REJECTED"),
      offer("VERIFIED", "EXPIRED"),
    ]);
    expect(c).toEqual({ verified: 1, pending: 2, rejected: 1, expired: 1 });
  });
  it("derives the sentence", () => {
    expect(heroSentence(1, { verified: 0, pending: 1, rejected: 0, expired: 0 })).toMatch(/^1 offer needs review/);
    expect(heroSentence(3, { verified: 1, pending: 2, rejected: 0, expired: 0 })).toMatch(/^2 offers need review/);
    expect(heroSentence(0, { verified: 0, pending: 0, rejected: 0, expired: 0 })).toMatch(/^Upload/);
  });
});

describe("stepper", () => {
  it("marks the next decision as current", () => {
    expect(stepperFor("OFFERED").steps.map((s) => s.state)).toEqual(["done", "current", "todo"]);
    expect(stepperFor("ACCEPTED").steps.map((s) => s.state)).toEqual(["done", "done", "current"]);
    expect(stepperFor("JOINED").steps.map((s) => s.state)).toEqual(["done", "done", "done"]);
  });
  it("highlights off-ramps", () => {
    const m = stepperFor("WITHDRAWN");
    expect(m.steps.map((s) => s.state)).toEqual(["done", "todo", "todo"]);
    expect(m.offRamps.find((o) => o.active)?.label).toBe("Withdrawn");
    expect(stepperFor("EXPIRED").offRamps.map((o) => o.label)).toContain("Expired");
  });
});

describe("checks", () => {
  const chk = (check_type: string, result: Check["result"]) => ({ check_type, result }) as Check;
  it("words outcomes", () => {
    expect(checkOutcome(chk("DOCUMENT_INTEGRITY", "PASS"))).toBe("Passed");
    expect(checkOutcome(chk("DUPLICATE", "PASS"))).toBe("None found");
    expect(checkOutcome(chk("X", "WARN"))).toBe("Review");
    expect(checkOutcome(chk("X", "FAIL"))).toBe("Failed");
  });
  it("orders and limits", () => {
    const r = keyChecks([chk("AI_ADVISORY", "INFO"), chk("DUPLICATE", "PASS"), chk("DOCUMENT_INTEGRITY", "PASS")], 5);
    expect(r.map((c) => c.check_type)).toEqual(["DOCUMENT_INTEGRITY", "DUPLICATE"]);
  });
});

describe("consent sharing", () => {
  const now = Date.parse("2026-01-10T00:00:00Z");
  const grant = (permissions: string[], status = "ACTIVE", expires_at: string | null = null) =>
    ({ permissions, status, expires_at }) as unknown as Consent;
  it("ignores inactive and expired grants", () => {
    const a = activeGrants(
      [
        grant(["VIEW_COMPANY"]),
        grant(["VIEW_ROLE"], "REVOKED"),
        grant(["VIEW_ROLE"], "ACTIVE", "2026-01-01T00:00:00Z"),
      ],
      now,
    );
    expect(a).toHaveLength(1);
  });
  it("derives field states", () => {
    const f = sharedFields([grant(["VIEW_COMPANY", "VIEW_COMPENSATION"])]);
    expect(f.map((x) => x.state)).toEqual(["partial", "shared", "shared", "none"]);
  });
  it("flags warning notifications", () => {
    expect(isWarningType("CONSENT_REVOKED")).toBe(true);
    expect(isWarningType("CREDENTIAL_ISSUED")).toBe(false);
  });
});
