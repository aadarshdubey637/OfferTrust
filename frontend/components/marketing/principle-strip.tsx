"use client";

import { Bot, Copy, Fingerprint, Gavel, ListChecks, Lock, ScanText, ScrollText, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useT } from "@/lib/i18n/language-provider";

/** Only claims the product actually implements. */
const ICONS: readonly LucideIcon[] = [ListChecks, Fingerprint, Lock, ScrollText, ScanText, Copy, Gavel, Users, Bot];

function Row({ hidden }: { hidden?: boolean }) {
  const t = useT();
  return (
    <ul className="flex shrink-0 items-center gap-12 pr-12" aria-hidden={hidden || undefined}>
      {t.strip.items.map((label, i) => {
        const Icon = ICONS[i];
        return (
          <li key={label} className="flex items-center gap-2.5 whitespace-nowrap text-sm font-medium text-forest-ink">
            <Icon className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
            {label}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Dark forest trust strip under the hero, scrolling continuously (marquee).
 * The list is rendered twice so the loop is seamless; the copy is hidden from screen readers.
 * Pauses on hover/focus and stays still for users who prefer reduced motion.
 */
export function PrincipleStrip() {
  const t = useT();
  return (
    <section aria-label={t.strip.aria} className="overflow-hidden border-t border-forest-line bg-forest-deep py-6">
      <div className="marquee-track flex w-max">
        <Row />
        <Row hidden />
      </div>
    </section>
  );
}
