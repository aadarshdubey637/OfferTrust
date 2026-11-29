import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

const GUIDE = [
  {
    n: 1,
    title: "Verify a credential",
    text: "Paste the credential ID a candidate shared with you.",
    href: "/hr/verification",
  },
  {
    n: 2,
    title: "Ask for consent",
    text: "Request access to specific claims, per offer or across all offers.",
    href: "/hr/consent",
  },
  {
    n: 3,
    title: "Check other offers",
    text: "See whether a candidate holds other verified offers.",
    href: "/hr/candidates",
  },
] as const;

/** First-run checklist shown until the recruiter has any activity. */
export function FirstRunGuide() {
  return (
    <Card className="mb-6">
      <CardHeader eyebrow="Getting started" title="Get started in three steps" />
      <CardBody>
        <ol className="grid gap-4 md:grid-cols-3">
          {GUIDE.map((g) => (
            <li key={g.n} className="rounded-xl border border-line bg-cream p-4">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-forest font-display text-sm text-white">
                {g.n}
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">{g.title}</p>
              <p className="mt-1 text-[13px] text-slate">{g.text}</p>
              <Link href={g.href} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand">
                Open <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
