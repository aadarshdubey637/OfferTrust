"use client";

import Link from "next/link";
import { LinkButtonClass } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { useT } from "@/lib/i18n/language-provider";

export function CtaSection() {
  const t = useT();
  return (
    <section aria-labelledby="cta-title" className="px-5 pb-20">
      <div className="mx-auto max-w-6xl rounded-card bg-forest px-6 py-14 text-center text-white sm:px-10">
        <Eyebrow tone="light" className="mb-3">
          {t.cta.eyebrow}
        </Eyebrow>
        <h2 id="cta-title" className="font-display text-3xl leading-tight text-white sm:text-[44px]">
          {t.cta.title}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-forest-ink">{t.cta.body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/register" className={LinkButtonClass("cream", "lg")}>
            {t.cta.getStarted}
          </Link>
          <Link href="/verify" className={LinkButtonClass("onDark", "lg")}>
            {t.cta.verify}
          </Link>
        </div>
      </div>
    </section>
  );
}
