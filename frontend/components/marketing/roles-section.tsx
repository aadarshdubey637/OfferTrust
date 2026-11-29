"use client";

import { BadgeCheck, Building2, Scale, UserCheck, Users } from "lucide-react";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cardClass, SectionHeading } from "./section-heading";
import { useT } from "@/lib/i18n/language-provider";

const ICONS = [UserCheck, Users, Building2, Scale] as const;

export function RolesSection() {
  const t = useT();
  return (
    <section id="roles" aria-labelledby="roles-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="roles-title" eyebrow={t.roles.eyebrow} title={t.roles.title} />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {t.roles.items.map((r, i) => {
          const Icon = ICONS[i];
          return (
            <li key={i} className={cardClass}>
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 bg-nav-active text-nav-active-ink">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <Eyebrow as="span">{r.label}</Eyebrow>
              </div>
              <h3 className="mt-4 font-display text-xl leading-snug text-ink">{r.title}</h3>
              <ul className="mt-3 space-y-2">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-2 text-sm text-slate">
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
