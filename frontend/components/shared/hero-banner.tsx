import { Eyebrow } from "@/components/ui/eyebrow";
import { Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export interface HeroStat {
  label: string;
  /** `null` while loading: a placeholder keeps the cell's height. */
  value: React.ReactNode | null;
  /** Gold number, for the stat that needs attention (e.g. Pending). */
  highlight?: boolean;
}

/**
 * Dashboard hero: deep forest card with an optional gold eyebrow, a serif title, a subtitle,
 * actions (use `LinkButtonClass("cream")` / `LinkButtonClass("onDark")`) and an optional
 * darker stat strip split into equal cells. Contrast: white 9.2:1, gold 5.4:1, strip labels 8.7:1.
 */
export function HeroPanel({
  eyebrow,
  title,
  subtitle,
  actions,
  stats,
  statsLabel = "Summary",
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  stats?: HeroStat[];
  statsLabel?: string;
}) {
  return (
    <section className="mb-6 overflow-hidden rounded-card bg-forest text-white">
      <div className="flex flex-wrap items-end justify-between gap-6 px-6 py-7 sm:px-8 sm:py-9">
        <div className="min-w-0 max-w-2xl">
          {eyebrow && (
            <Eyebrow tone="light" className="mb-2">
              {eyebrow}
            </Eyebrow>
          )}
          <h1 className="font-display text-3xl leading-tight text-white sm:text-[40px]">{title}</h1>
          {subtitle && <p className="mt-3 text-base text-forest-ink">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
      {stats && stats.length > 0 && (
        <dl
          aria-label={statsLabel}
          className={cn(
            "grid grid-cols-2 bg-forest-deep sm:grid-cols-4",
            "[&>div]:border-forest-line [&>div:nth-child(n+3)]:border-t sm:[&>div:nth-child(n+3)]:border-t-0",
            "[&>div:nth-child(even)]:border-l sm:[&>div:not(:first-child)]:border-l",
          )}
        >
          {stats.map((s) => (
            <div key={s.label} className="px-6 py-4 sm:px-8">
              <dt className="text-xs font-medium text-forest-ink">{s.label}</dt>
              <dd className={cn("mt-1 font-display text-3xl leading-none", s.highlight ? "text-gold" : "text-white")}>
                {s.value ?? <Skeleton className="h-7 w-10 bg-forest-line" />}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Backwards-compatible name used by the HR, Company and Admin dashboards. */
export const HeroBanner = HeroPanel;
