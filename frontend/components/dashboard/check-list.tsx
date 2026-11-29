import type { CheckOutcome } from "@/lib/candidate-dashboard";
import { cn } from "@/lib/utils";

const OUTCOME_CLASS: Record<CheckOutcome, string> = {
  Passed: "text-ok",
  "None found": "text-ok",
  Review: "text-warn-ink",
  Failed: "text-bad",
  Pending: "text-slate",
};

/** Label-left / result-right list of checks. Results are always words, coloured for emphasis only. */
export function CheckList({ items }: { items: { key: string; label: string; outcome: CheckOutcome }[] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map((c) => (
        <div key={c.key} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-sm text-ink">{c.label}</dt>
          <dd className={cn("text-sm font-semibold", OUTCOME_CLASS[c.outcome])}>{c.outcome}</dd>
        </div>
      ))}
    </dl>
  );
}
