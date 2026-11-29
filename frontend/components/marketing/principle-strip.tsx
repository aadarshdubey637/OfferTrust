import { Fingerprint, ListChecks, Lock, ScrollText } from "lucide-react";

const ITEMS = [
  [ListChecks, "13 explainable checks"],
  [Fingerprint, "Ed25519-signed passports"],
  [Lock, "Consent you control"],
  [ScrollText, "Tamper-evident ledger"],
] as const;

/** Dark forest trust strip under the hero. Only claims the product actually implements. */
export function PrincipleStrip() {
  return (
    <section aria-label="Trust highlights" className="border-t border-forest-line bg-forest-deep">
      <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-4 px-5 py-6 md:grid-cols-4">
        {ITEMS.map(([Icon, t]) => (
          <li key={t} className="flex items-center gap-2.5 text-sm font-medium text-forest-ink">
            <Icon className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}
