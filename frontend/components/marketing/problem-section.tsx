"use client";

import { FileWarning, Search, Users } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";
import { useT } from "@/lib/i18n/language-provider";

const ICONS = [FileWarning, Search, Users] as const;

export function ProblemSection() {
  const t = useT();
  return (
    <section aria-labelledby="problem-title" className="mx-auto max-w-6xl px-5 py-20">
      <SectionHeading id="problem-title" eyebrow={t.problem.eyebrow} title={t.problem.title} />
      <ul className="mt-10 grid gap-5 md:grid-cols-3">
        {t.problem.items.map(([title, d], i) => {
          const Icon = ICONS[i];
          return (
            <li key={title} className={cardClass}>
              <span className="grid h-11 w-11 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 bg-warn-soft text-warn-ink">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate">{d}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
