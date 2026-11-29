import { BarChart3, Flag, Scale, ShieldCheck } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";

const ITEMS = [
  [Flag, "Report fake offers, impersonation and misleading pay"],
  [ShieldCheck, "Reviewers investigate with cited evidence"],
  [Scale, "Affected parties appeal to a different reviewer"],
  [BarChart3, "Aggregate-only analytics, small groups suppressed"],
] as const;

export function TransparencySection() {
  return (
    <section aria-labelledby="transparency-title" className="mx-auto max-w-6xl px-5 py-20">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <SectionHeading
          id="transparency-title"
          eyebrow="Transparency & analytics"
          title="Accountability backed by evidence."
          intro="Anyone can report a suspicious offer. Human reviewers examine evidence, record a reasoned decision and allow appeals. Nobody is flagged by an automated score, and restricted records are never public."
        />
        <ul className={`${cardClass} divide-y divide-line py-2`}>
          {ITEMS.map(([Icon, t]) => (
            <li key={t} className="flex gap-3 py-3.5 text-sm text-ink">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
