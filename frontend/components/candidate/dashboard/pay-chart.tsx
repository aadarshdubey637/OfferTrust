import { formatLpa } from "@/lib/candidate-dashboard";
import { cn } from "@/lib/utils";
import { useAppT } from "@/lib/i18n/language-provider";

export interface PayBar {
  key: string;
  name: string;
  total: number;
  fixed: number | null;
  variable: number | null;
  /** Market median for the same role, only when a real (non-suppressed) benchmark exists. */
  median?: number | null;
}

/**
 * Stacked fixed/variable column per offer with the LPA value on top and an optional dashed
 * amber market-median line. Pure HTML/CSS; the numbers are repeated in a screen-reader table.
 */
export function PayChart({ bars }: { bars: PayBar[] }) {
  const t = useAppT().candidate.pay;
  if (bars.length === 0) return null;
  const top = Math.max(...bars.map((b) => Math.max(b.total, b.median ?? 0))) * 1.12;
  const pct = (v: number) => `${(v / top) * 100}%`;
  return (
    <figure>
      <div className="flex h-56 items-end gap-4 border-b border-line px-2 sm:gap-8" aria-hidden="true">
        {bars.map((b) => (
          <div key={b.key} className="relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <div
              className="relative mx-auto flex w-full max-w-16 flex-col justify-end"
              style={{ height: pct(b.total) }}
            >
              <span className="tabular absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-semibold text-ink">
                {formatLpa(b.total)}
              </span>
              {b.variable != null && b.variable > 0 && (
                <span
                  className="rounded-t-md bg-chart-variable"
                  style={{ height: `${(b.variable / b.total) * 100}%` }}
                />
              )}
              <span
                className={cn("flex-1 bg-chart-fixed", (b.variable == null || b.variable <= 0) && "rounded-t-md")}
              />
            </div>
            {b.median != null && (
              <span
                className="absolute inset-x-0 border-t-2 border-dashed border-warn"
                style={{ bottom: pct(b.median) }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-4 px-2 sm:gap-8" aria-hidden="true">
        {bars.map((b) => (
          <span key={b.key} className="min-w-0 flex-1 truncate text-center text-xs text-slate">
            {b.name}
          </span>
        ))}
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-chart-fixed" aria-hidden="true" /> {t.fixed}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-chart-variable" aria-hidden="true" /> {t.variable}
        </span>
        {bars.some((b) => b.median != null) && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-warn" aria-hidden="true" /> {t.median}
          </span>
        )}
        <span>(LPA)</span>
      </figcaption>
      {/* i18n boundary: the screen-reader data table stays English for now. */}
      <table className="sr-only">
        <caption>Annual CTC per offer in lakhs per annum</caption>
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col">Total</th>
            <th scope="col">Fixed</th>
            <th scope="col">Variable</th>
            <th scope="col">Market median</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <th scope="row">{b.name}</th>
              <td>{formatLpa(b.total)}</td>
              <td>{formatLpa(b.fixed)}</td>
              <td>{formatLpa(b.variable)}</td>
              <td>{b.median != null ? formatLpa(b.median) : "Not available"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
