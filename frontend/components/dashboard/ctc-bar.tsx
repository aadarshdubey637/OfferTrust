import { ctcCaption, type CtcSplit } from "@/lib/candidate-dashboard";

/**
 * Horizontal CTC bar: dark fixed segment + light variable segment, width proportional to `max`.
 * Renders `emptyLabel` (default "—") when compensation is hidden or missing. The caption carries the numbers, so colour is never the only cue.
 */
export function CtcBar({ split, max, emptyLabel = "—" }: { split: CtcSplit | null; max: number; emptyLabel?: string }) {
  if (!split || max <= 0) return <span className="text-xs text-slate">{emptyLabel}</span>;
  const width = Math.max(4, Math.round((split.total / max) * 100));
  const fixedPct = split.fixed == null ? 100 : (split.fixed / split.total) * 100;
  return (
    <div className="min-w-36">
      <div className="h-2 w-full rounded-full bg-muted" aria-hidden="true">
        <div className="anim-grow-x flex h-2 overflow-hidden rounded-full" style={{ width: `${width}%` }}>
          <span className="h-full bg-chart-fixed" style={{ width: `${fixedPct}%` }} />
          {split.variable != null && <span className="h-full flex-1 bg-chart-variable" />}
        </div>
      </div>
      <p className="tabular mt-1.5 text-xs text-slate">{ctcCaption(split)}</p>
    </div>
  );
}
