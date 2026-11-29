"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { CheckList } from "@/components/dashboard/check-list";
import { CtcBar } from "@/components/dashboard/ctc-bar";
import { LinkButtonClass } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Pill } from "@/components/ui/misc";
import type { CheckOutcome } from "@/lib/candidate-dashboard";

const PREVIEW_CHECKS: { key: string; label: string; outcome: CheckOutcome }[] = [
  { key: "integrity", label: "Document integrity", outcome: "Passed" },
  { key: "issuer", label: "Issuer confirmation", outcome: "Passed" },
  { key: "duplicate", label: "Duplicate letters", outcome: "None found" },
];

/** Illustrative product mock built from the real UI primitives. Hidden from assistive tech; the caption names it. */
function ProductPreview() {
  return (
    <figure className="w-full max-w-md justify-self-center lg:justify-self-end">
      <div
        aria-hidden="true"
        className="rounded-2xl border border-line bg-white p-5 text-ink shadow-pop transition duration-300 hover:-translate-y-1.5 hover:-rotate-1 sm:p-6"
      >
        <Eyebrow as="div">Your offers</Eyebrow>
        <div className="mt-3 rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold text-ink">Senior Software Engineer</div>
              <div className="text-xs text-slate">Example Org (demo)</div>
            </div>
            <Pill tone="ok" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Verified
            </Pill>
          </div>
          <div className="mt-4">
            <CtcBar split={{ total: 2400000, fixed: 2000000, variable: 400000 }} max={2600000} />
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-surface-subtle p-4">
          <div className="mb-3 text-xs font-semibold text-slate">Checks</div>
          <CheckList items={PREVIEW_CHECKS} />
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-forest-ink">
        Product preview — illustrative, not real data
      </figcaption>
    </figure>
  );
}

export function Hero() {
  const reduce = useReducedMotion();
  return (
    <section aria-labelledby="hero-title" className="bg-forest text-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-28 sm:pt-32 lg:grid-cols-[1.1fr_1fr] lg:pb-20">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Eyebrow tone="light" className="mb-4">
            Verified recruitment offers
          </Eyebrow>
          <h1 id="hero-title" className="font-display text-[40px] leading-[1.08] text-white sm:text-5xl lg:text-6xl">
            Trust every offer. Verify every opportunity.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-forest-ink">
            One platform to verify recruitment offers, keep compensation private, and build confidence between
            candidates and recruiters.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className={LinkButtonClass("cream", "lg", "group")}>
              Get started{" "}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <Link href="/verify" className={LinkButtonClass("onDark", "lg")}>
              Verify a credential
            </Link>
          </div>
        </motion.div>
        <ProductPreview />
      </div>
    </section>
  );
}
