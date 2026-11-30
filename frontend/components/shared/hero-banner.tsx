import { CountUp } from "@/components/shared/interactive";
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
 * darker glass stat strip split into equal cells (numbers count up from 0). Decorative glow, rings and a slow
 * light sheen sit behind the text (aria-hidden). Contrast: white 9.2:1, gold 5.4:1, strip labels 8.7:1.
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
    <section className="relative isolate mb-6 overflow-hidden rounded-card bg-forest text-white shadow-hero ring-1 ring-white/10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -right-24 -top-32 h-96 w-96 rounded-full bg-brand-vivid/25 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full border border-white/10" />
        <div className="absolute -right-2 -top-6 h-44 w-44 rounded-full border border-white/10" />
        <div className="absolute inset-0 bg-linear-to-br from-white/10 via-transparent to-transparent" />
        <div className="hero-sheen absolute inset-y-0 left-0 w-1/3" />
      </div>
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
            "grid grid-cols-2 border-t border-white/10 bg-forest-deep/75 backdrop-blur-md sm:grid-cols-4",
            "[&>div]:border-white/10 [&>div:nth-child(n+3)]:border-t sm:[&>div:nth-child(n+3)]:border-t-0",
            "[&>div:nth-child(even)]:border-l sm:[&>div:not(:first-child)]:border-l",
          )}
        >
          {stats.map((s) => (
            <div key={s.label} className="px-6 py-4 sm:px-8">
              <dt className="text-xs font-medium text-forest-ink">{s.label}</dt>
              <dd
                className={cn(
                  "mt-1 font-display text-3xl leading-none",
                  s.highlight ? "glow-gold text-gold" : "text-white",
                )}
              >
                {typeof s.value === "number" ? (
                  <CountUp key={s.value} value={s.value} className={s.highlight ? "text-gold" : undefined} />
                ) : (
                  (s.value ?? <Skeleton className="h-7 w-10 bg-forest-line" />)
                )}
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
