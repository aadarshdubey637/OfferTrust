/** Tiny inline trend line. Decorative: the numbers it summarises are always shown next to it. */
export function Sparkline({
  values,
  width = 96,
  height = 28,
  className = "stroke-brand",
}: {
  values: readonly number[];
  width?: number;
  height?: number;
  className?: string;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const step = width / (values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(height - 3 - (v / max) * (height - 6)).toFixed(1)}`);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="shrink-0">
      <polyline points={points.join(" ")} fill="none" strokeWidth={2} strokeLinecap="round" className={className} />
    </svg>
  );
}
