"use client";

import { Briefcase, Building2, ShieldCheck, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { DEMO_PERSONA_KEYS, isDemoMode } from "@/lib/demo";
import { useT } from "@/lib/i18n/language-provider";

const ICONS: readonly LucideIcon[] = [UserRound, Briefcase, Building2, ShieldCheck];

/**
 * "Try it live" row under the hero: one link per demo persona to `/login?demo=…`, which signs in once.
 * Rendered only on demo deployments (NEXT_PUBLIC_SHOW_DEMO=true); production builds show nothing.
 */
export function TryDemo() {
  const t = useT().tryDemo;
  if (!isDemoMode()) return null;
  return (
    <section aria-labelledby="try-demo-title" className="border-t border-forest-line bg-forest">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-5 py-5 sm:flex-row sm:justify-center sm:gap-5">
        <div className="text-center sm:text-left">
          <h2 id="try-demo-title" className="text-sm font-semibold text-white">
            {t.title}
          </h2>
          <p className="text-xs text-forest-ink">{t.hint}</p>
        </div>
        <ul aria-label={t.aria} className="flex flex-wrap justify-center gap-2">
          {DEMO_PERSONA_KEYS.map((key, i) => {
            const Icon = ICONS[i];
            return (
              <li key={key}>
                <Link
                  href={`/login?demo=${key}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-gold hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t.roles[i]}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
