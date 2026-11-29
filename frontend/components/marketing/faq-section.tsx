import { ChevronDown } from "lucide-react";
import { SectionHeading } from "./section-heading";

const FAQ = [
  [
    "Does OfferTrust prove an offer is real?",
    "It records what evidence is available. An offer is VERIFIED only when a verified organization has confirmed it (or issued it through OfferTrust) and its integrity checks pass. Anything less is shown as pending, unconfirmed or needing review — never as 'fake'.",
  ],
  [
    "Who can see my salary?",
    "You, and the issuing organization for offers it issued. A recruiter sees compensation only if you approve a specific, time-limited request — and you can revoke it instantly.",
  ],
  [
    "Does AI decide anything?",
    "No. AI only helps extract fields and explain signals. Verification, consent and fraud outcomes are decided by deterministic rules and human reviewers.",
  ],
  [
    "Is the credential a legal certificate?",
    "No. It is an informational record within the OfferTrust network and reflects the information available at the time of checking.",
  ],
];
export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto max-w-3xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions, answered honestly." />
      <div className="mt-10 space-y-3">
        {FAQ.map(([q, a]) => (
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
