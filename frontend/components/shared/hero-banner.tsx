import { SceneBackdrop } from "@/components/illustrations";

/** Dashboard header: solid dark surface with decorative artwork on the right. Text stays on solid colour (contrast >= 12:1). */
export function HeroBanner({
  title,
  subtitle,
  actions,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="relative mb-6 overflow-hidden rounded-card bg-linear-to-br from-[#0b1a2e] via-navy to-[#10372f] px-6 py-7 sm:px-8 sm:py-9">
      <SceneBackdrop />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl min-w-0">
          <h1 className="text-2xl font-semibold leading-tight text-white sm:text-[32px]">{title}</h1>
          {subtitle && <p className="mt-2 text-base text-[#c9d6e4]">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </section>
  );
}
