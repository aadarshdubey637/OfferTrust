import { EyeOff, Fingerprint, Lock, ScrollText } from "lucide-react";
import { cardClass, SectionHeading } from "./section-heading";

const ITEMS = [
  [Lock, "Private by default", "Salary is released only with explicit, purpose-bound, revocable consent."],
  [
    EyeOff,
    "Minimal public checks",
    "The public page shows issuer, status and integrity — never salary or personal data.",
  ],
  [
    Fingerprint,
    "Cryptographic integrity",
    "Documents are hashed and credentials are Ed25519-signed, so tampering is detectable.",
  ],
  [ScrollText, "Tamper-evident trail", "Every verification, access and decision is recorded in a hash-chained log."],
] as const;

export function PrivacySection() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading
        id="privacy-title"
        eyebrow="Privacy & consent"
        title="Your data. Your permission."
        intro="A recruiter sees compensation only after you approve a specific, time-limited request — and you can revoke it at any time."
      />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(([Icon, t, d]) => (
          <li key={t} className={cardClass}>
            <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-ink">{t}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
