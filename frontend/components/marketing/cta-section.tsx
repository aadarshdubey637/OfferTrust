import Link from "next/link";
import { LinkButtonClass } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";

export function CtaSection() {
  return (
    <section aria-labelledby="cta-title" className="px-5 pb-20">
      <div className="mx-auto max-w-6xl rounded-card bg-forest px-6 py-14 text-center text-white sm:px-10">
        <Eyebrow tone="light" className="mb-3">
          Get started
        </Eyebrow>
        <h2 id="cta-title" className="font-display text-3xl leading-tight text-white sm:text-[44px]">
          Ready to trust every offer?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-forest-ink">
          Verification reflects the evidence available at the time of checking. OfferTrust credentials are informational
          and not legal certifications.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/register" className={LinkButtonClass("cream", "lg")}>
            Get started
          </Link>
          <Link href="/verify" className={LinkButtonClass("onDark", "lg")}>
            Verify a credential
          </Link>
        </div>
      </div>
    </section>
  );
}
