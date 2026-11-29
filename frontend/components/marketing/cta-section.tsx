"use client";

import Link from "next/link";
import { LinkButtonClass } from "@/components/ui/button";

export function CtaSection() {
  return (
    <section className="px-5 pb-24">
      <div className="bg-navy relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-8 py-16 text-center text-white">
        <div className="absolute -left-10 top-0 h-60 w-60 rounded-full bg-brand/40 blur-3xl" aria-hidden="true" />
        <div className="absolute -right-10 bottom-0 h-60 w-60 rounded-full bg-ok/30 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">Ready to trust every offer?</h2>
          <p className="mx-auto mt-4 max-w-xl text-white/70">
            Verification reflects the evidence available at the time of checking. OfferTrust credentials are
            informational and not legal certifications.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/register"
              className={LinkButtonClass("primary", "lg", "shadow-[0_10px_30px_-8px_rgba(49,94,251,0.8)]")}
            >
              Get started free
            </Link>
            <Link
              href="/verify"
              className={LinkButtonClass(
                "outline",
                "lg",
                "border-white/20 bg-transparent text-white hover:bg-white/10",
              )}
            >
              Check a credential
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
