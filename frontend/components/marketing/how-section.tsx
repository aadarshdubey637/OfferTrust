"use client";

import { cardClass, SectionHeading } from "./section-heading";
import { useT } from "@/lib/i18n/language-provider";

export function HowSection() {
  const t = useT();
  return (
    <section id="how" aria-labelledby="how-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="how-title" eyebrow={t.how.eyebrow} title={t.how.title} />
      <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {t.how.steps.map(([title, d], i) => (
          <li key={title} className={cardClass}>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-forest font-display text-lg text-white">
              {i + 1}
            </span>
            <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p>
          </li>
        ))}
      </ol>
      <p className="mt-8 max-w-2xl text-sm text-slate">{t.how.note}</p>
    </section>
  );
}
