"use client";

import { BarChart3, Flag, Scale, ShieldCheck } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";
import { useT } from "@/lib/i18n/language-provider";

const ICONS = [Flag, ShieldCheck, Scale, BarChart3] as const;

export function TransparencySection() {
  const t = useT();
  return (
    <section aria-labelledby="transparency-title" className="mx-auto max-w-6xl px-5 py-20">
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <SectionHeading
          id="transparency-title"
          eyebrow={t.transparency.eyebrow}
          title={t.transparency.title}
          intro={t.transparency.intro}
        />
        <ul className={`${cardClass} divide-y divide-line py-2`}>
          {t.transparency.items.map((item, i) => {
            const Icon = ICONS[i];
            return (
              <li key={item} className="flex gap-3 py-3.5 text-sm text-ink">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                {item}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
