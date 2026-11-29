import { FileWarning, Search, Users } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";

const ITEMS = [
  [
    FileWarning,
    "Fake & edited letters",
    "A PDF can look perfect and still be forged — or look unusual and be genuine. Appearance is not proof.",
  ],
  [
    Search,
    "Unverifiable pay claims",
    "Recruiters can't confirm what a competing offer really pays, so decisions rest on trust alone.",
  ],
  [
    Users,
    "Impersonation & reuse",
    "Fraudsters copy company templates and recycle the same document across many candidates.",
  ],
] as const;

export function ProblemSection() {
  return (
    <section aria-labelledby="problem-title" className="mx-auto max-w-6xl px-5 py-20">
      <SectionHeading id="problem-title" eyebrow="The problem" title="Offers are easy to fake and hard to check." />
      <ul className="mt-10 grid gap-5 md:grid-cols-3">
        {ITEMS.map(([Icon, t, d]) => (
          <li key={t} className={cardClass}>
            <span className="grid h-11 w-11 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 bg-warn-soft text-warn-ink">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-ink">{t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate">{d}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
