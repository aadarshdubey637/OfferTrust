import { cn } from "@/lib/utils";

export interface Segment {
  label: string;
  value: number;
  /** Tailwind background class, for example "bg-ok". */
  color: string;
}

/**
 * Stacked horizontal bar with a legend that prints every label and count,
 * so each segment is identifiable without colour.
 */
export function SegmentBar({ segments, label }: { segments: readonly Segment[]; label: string }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  if (total === 0) return <p className="text-sm text-slate">Nothing to show yet.</p>;
  return (
    <figure aria-label={label}>
      <div className="anim-grow-x flex h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <span key={s.label} className={cn("h-full", s.color)} style={{ width: `${(s.value / total) * 100}%` }} />
          ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] text-slate">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", s.color)} aria-hidden="true" />
            <span className="truncate">{s.label}</span>
            <span className="tabular ml-auto font-semibold text-ink">{s.value}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** Horizontal funnel: each step shows its count and a bar scaled to the largest step. */
export function FunnelBars({ steps }: { steps: readonly { label: string; value: number }[] }) {
  const top = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className="space-y-3">
      {steps.map((s) => (
        <li key={s.label}>
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-slate">{s.label}</span>
            <span className="tabular font-semibold text-ink">{s.value}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="anim-grow-x h-full rounded-full bg-brand" style={{ width: `${(s.value / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
