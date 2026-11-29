"use client";

import { ChevronDown } from "lucide-react";
import { SectionHeading } from "./section-heading";
import { useT } from "@/lib/i18n/language-provider";

export function FaqSection() {
  const t = useT();
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto max-w-3xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="faq-title" eyebrow={t.faq.eyebrow} title={t.faq.title} />
      <div className="mt-10 space-y-3">
        {t.faq.items.map(([q, a]) => (
          <details
            key={q}
            className="border border-line bg-white group rounded-2xl px-5 py-4 transition-colors hover:border-brand/40 [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer items-center justify-between gap-4 text-[15px] font-medium text-ink">
              {q}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-slate transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-slate">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
