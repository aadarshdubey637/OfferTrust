import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";

/** Amber uppercase eyebrow + serif h2 used by every landing section. `id` labels the section. */
export function SectionHeading({
  eyebrow,
  title,
  id,
  intro,
  light = false,
  className,
}: {
  eyebrow: string;
  title: string;
  id: string;
  intro?: string;
  light?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <Eyebrow tone={light ? "light" : "default"} className="mb-2">
        {eyebrow}
      </Eyebrow>
      <h2 id={id} className={cn("font-display text-3xl leading-tight sm:text-4xl", light ? "text-white" : "text-ink")}>
        {title}
      </h2>
      {intro && <p className={cn("mt-3 text-base", light ? "text-forest-ink" : "text-slate")}>{intro}</p>}
    </div>
  );
}

/** White rounded-2xl card on cream. */
export const cardClass = "h-full rounded-2xl border border-line bg-white p-6";
