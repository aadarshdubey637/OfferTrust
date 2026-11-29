"use client";

import { EyeOff, Fingerprint, Lock, ScrollText } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";
import { useT } from "@/lib/i18n/language-provider";

const ICONS = [Lock, EyeOff, Fingerprint, ScrollText] as const;

export function PrivacySection() {
  const t = useT();
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="privacy-title" eyebrow={t.privacy.eyebrow} title={t.privacy.title} intro={t.privacy.intro} />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {t.privacy.items.map(([title, d], i) => {
          const Icon = ICONS[i];
          return (
            <li key={title} className={cardClass}>
              <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
              <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
