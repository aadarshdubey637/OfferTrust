import { describe, expect, it } from "vitest";
import { ageInDays, countBy, countByDay, toChartRows } from "@/lib/dashboard";

describe("dashboard helpers", () => {
  it("counts by key and ignores empty keys", () => {
    expect(countBy([{ s: "A" }, { s: "A" }, { s: "B" }, { s: null }], (x) => x.s)).toEqual({ A: 2, B: 1 });
  });

  it("buckets timestamps per day, oldest first, today included", () => {
    const today = new Date("2026-03-10T12:00:00Z");
    const rows = countByDay(
      ["2026-03-10T01:00:00Z", "2026-03-10T23:00:00Z", "2026-03-08T05:00:00Z", "2025-01-01"],
      3,
      today,
    );
    expect(rows.map((r) => r.date)).toEqual(["2026-03-08", "2026-03-09", "2026-03-10"]);
    expect(rows.map((r) => r.value)).toEqual([1, 0, 2]);
  });

  it("computes whole-day age and never goes negative", () => {
    const now = new Date("2026-03-10T00:00:00Z").getTime();
    expect(ageInDays("2026-03-07T12:00:00Z", now)).toBe(2);
    expect(ageInDays("2026-03-12T00:00:00Z", now)).toBe(0);
    expect(ageInDays(null, now)).toBe(0);
  });

  it("drops zero counts when building chart rows", () => {
    expect(toChartRows({ A: 2, B: 0 }, (k) => k.toLowerCase())).toEqual([{ name: "a", value: 2 }]);
  });
});
