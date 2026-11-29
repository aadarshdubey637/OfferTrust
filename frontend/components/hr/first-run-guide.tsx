"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { useAppT } from "@/lib/i18n/language-provider";

const HREFS = ["/hr/verification", "/hr/consent", "/hr/candidates"] as const;

/** First-run checklist shown until the recruiter has any activity. */
export function FirstRunGuide() {
  const t = useAppT().hr.guide;
  const guide = t.steps.map((s, i) => ({ ...s, n: i + 1, href: HREFS[i] }));
  return (
    <Card className="mb-6">
      <CardHeader eyebrow={t.eyebrow} title={t.title} />
      <CardBody>
        <ol className="grid gap-4 md:grid-cols-3">
          {guide.map((g) => (
            <li key={g.n} className="rounded-xl border border-line bg-cream p-4">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-forest font-display text-sm text-white">
                {g.n}
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">{g.title}</p>
              <p className="mt-1 text-[13px] text-slate">{g.text}</p>
              <Link href={g.href} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand">
                {t.open} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
