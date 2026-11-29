import { describe, expect, it } from "vitest";
import { formatDate, formatMoney, greeting, timeAgo, titleCase } from "@/lib/format";

describe("formatMoney", () => {
  it("formats INR with Indian grouping and no decimals", () => {
    expect(formatMoney(1800000, "INR")).toBe("₹18,00,000");
  });
  it("shows a dash for missing values instead of inventing a number", () => {
    expect(formatMoney(null, "INR")).toBe("—");
    expect(formatMoney(undefined)).toBe("—");
  });
  it("falls back gracefully for an invalid currency code", () => {
    expect(formatMoney(5, "NOT_A_CODE")).toContain("5");
  });
});

describe("formatDate / timeAgo / titleCase", () => {
  it("returns a dash for empty or invalid dates", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
  });
  it("formats a valid date", () => {
    expect(formatDate("2026-03-15")).toMatch(/15 Mar 2026/);
  });
  it("describes recent times", () => {
    expect(timeAgo(new Date().toISOString())).toBe("just now");
    expect(timeAgo(new Date(Date.now() - 2 * 3600_000).toISOString())).toBe("2h ago");
  });
  it("title-cases enum values", () => {
    expect(titleCase("NEEDS_REVIEW")).toBe("Needs Review");
    expect(titleCase(null)).toBe("—");
  });
  it("greets by time of day", () => {
    expect(["Good morning", "Good afternoon", "Good evening"]).toContain(greeting());
  });
});
