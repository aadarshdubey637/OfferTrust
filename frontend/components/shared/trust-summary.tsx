import { SegmentBar } from "@/components/dashboard/segment-bar";
import type { Check } from "@/lib/api/types";

type Bucket = "passed" | "review" | "failed" | "other";

const BUCKET: Record<Check["result"], Bucket> = {
  PASS: "passed",
  WARN: "review",
  PENDING: "review",
  FAIL: "failed",
  UNKNOWN: "other",
  INFO: "other",
};

/** Count checks per outcome bucket. Advisory AI notes are excluded: they never count toward trust. */
export function summarizeChecks(checks: readonly Check[]) {
  const counts: Record<Bucket, number> = { passed: 0, review: 0, failed: 0, other: 0 };
  const scored = checks.filter((c) => c.check_type !== "AI_ADVISORY");
  for (const c of scored) counts[BUCKET[c.result]] += 1;
  const attention = scored.find((c) => c.result === "FAIL") ?? scored.find((c) => BUCKET[c.result] === "review");
  return { counts, total: scored.length, attention };
}

/**
 * One-glance summary of the explainable checks: how many passed, need review or failed,
 * plus the first reason worth reading. It only restates the check results; it decides nothing.
 */
export function TrustSummary({ checks }: { checks: readonly Check[] }) {
  const { counts, total, attention } = summarizeChecks(checks);
  if (total === 0) return null;
  return (
    <section aria-label="Trust summary" className="space-y-3 border-b border-line px-5 py-4">
      <p className="text-sm text-navy">
        <span className="font-semibold">
          {counts.passed} of {total} checks passed
        </span>
        {counts.failed > 0 && <span> · {counts.failed} failed</span>}
        {counts.review > 0 && <span> · {counts.review} need review</span>}
      </p>
      <SegmentBar
        label="Verification checks by outcome"
        segments={[
          { label: "Passed", value: counts.passed, color: "bg-ok" },
          { label: "Needs review", value: counts.review, color: "bg-warn" },
          { label: "Failed", value: counts.failed, color: "bg-bad" },
          { label: "Not applicable", value: counts.other, color: "bg-slate" },
        ]}
      />
      {attention && (
        <p className="text-[13px] text-slate">
          <span className="font-medium text-navy">Look at first: </span>
          {attention.explanation}
        </p>
      )}
    </section>
  );
}
