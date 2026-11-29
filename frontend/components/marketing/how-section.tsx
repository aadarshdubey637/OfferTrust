import { cardClass, SectionHeading } from "./section-heading";

const STEPS = [
  ["Upload or issue", "Candidates upload an offer PDF. Verified companies issue offers directly through OfferTrust."],
  [
    "Extract & check",
    "Fields are extracted with page-level evidence, then checked for integrity, duplicates and inconsistencies.",
  ],
  [
    "Issuer confirms",
    "An authorized member of a verified organization confirms the offer. Appearance alone never verifies it.",
  ],
  ["Get a credential", "A signed Verification Passport is created with a public-safe check page and QR code."],
] as const;

export function HowSection() {
  return (
    <section id="how" aria-labelledby="how-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="how-title" eyebrow="How it works" title="From a PDF to a verifiable credential." />
      <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([t, d], i) => (
          <li key={t} className={cardClass}>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-forest font-display text-lg text-white">
              {i + 1}
            </span>
            <h3 className="mt-4 text-lg font-semibold text-ink">{t}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{d}</p>
          </li>
        ))}
      </ol>
      <p className="mt-8 max-w-2xl text-sm text-slate">
        AI assists with extraction and explanations only. It never decides verification, consent, or fraud outcomes —
        those require evidence and human review.
      </p>
    </section>
  );
}
