import { Bot, Copy, Fingerprint, Gavel, ListChecks, Lock, ScanText, ScrollText, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";

/** Only claims the product actually implements. */
const ITEMS: readonly (readonly [LucideIcon, string])[] = [
  [ListChecks, "13 explainable checks"],
  [Fingerprint, "Ed25519-signed passports"],
  [Lock, "Consent you control"],
  [ScrollText, "Tamper-evident ledger"],
  [ScanText, "OCR salary and company extraction"],
  [Copy, "Duplicate offer detection"],
  [Gavel, "Human decisions with appeals"],
  [Users, "Anonymous pay benchmarks"],
  [Bot, "AI advises, never decides"],
];

function Row({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="flex shrink-0 items-center gap-12 pr-12" aria-hidden={hidden || undefined}>
      {ITEMS.map(([Icon, t]) => (
        <li key={t} className="flex items-center gap-2.5 whitespace-nowrap text-sm font-medium text-forest-ink">
          <Icon className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
          {t}
        </li>
      ))}
    </ul>
  );
}

/**
 * Dark forest trust strip under the hero, scrolling continuously (marquee).
 * The list is rendered twice so the loop is seamless; the copy is hidden from screen readers.
 * Pauses on hover/focus and stays still for users who prefer reduced motion.
 */
export function PrincipleStrip() {
  return (
    <section aria-label="Trust highlights" className="overflow-hidden border-t border-forest-line bg-forest-deep py-6">
      <div className="marquee-track flex w-max">
        <Row />
        <Row hidden />
      </div>
    </section>
  );
}
