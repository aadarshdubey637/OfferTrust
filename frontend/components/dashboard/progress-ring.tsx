import { cn } from "@/lib/utils";

/**
 * Circular progress indicator. The value is always printed in the centre
 * (and exposed as a meter), so meaning never depends on colour.
 */
export function ProgressRing({
  value,
  max,
  label,
  size = 84,
  tone = "brand",
  className,
}: {
  value: number;
  max: number;
  label: string;
  size?: number;
  tone?: "brand" | "warn" | "bad";
  className?: string;
}) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const ratio = max > 0 ? Math.min(1, value / max) : 0;
  const color = { brand: "stroke-brand", warn: "stroke-warn", bad: "stroke-bad" }[tone];
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("relative inline-grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - ratio)}
          className={cn(color, "anim-arc glow-arc transition-[stroke-dashoffset] duration-700")}
          style={{ "--arc-from": circ } as React.CSSProperties}
        />
      </svg>
      <span className="tabular absolute text-sm font-semibold text-ink">
        {value}/{max}
      </span>
    </div>
  );
}
