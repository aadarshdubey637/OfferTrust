"use client";

import { useQueries } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";
import { companyOf } from "@/components/candidate/dashboard/offers-card";
import type { PayBar } from "@/components/candidate/dashboard/pay-chart";
import { SectionCard } from "@/components/dashboard/section-card";
import { Skeleton } from "@/components/ui/misc";
import { Analytics } from "@/lib/api/endpoints";
import type { Offer } from "@/lib/api/types";
import { splitCtc } from "@/lib/candidate-dashboard";

const PayChart = dynamic(() => import("@/components/candidate/dashboard/pay-chart").then((m) => m.PayChart), {
  ssr: false,
  loading: () => <Skeleton className="h-72" />,
});

/** "Compare pay": stacked fixed/variable per INR offer, with a market median only where a real benchmark exists. */
export function PayCard({ offers, loading }: { offers: Offer[]; loading: boolean }) {
  const base = useMemo(
    () =>
      offers
        .filter((o) => (o.compensation?.currency ?? o.currency ?? "INR") === "INR")
        .map((o) => ({ o, split: splitCtc(o.compensation) }))
        .filter((r) => r.split)
        .slice(0, 5),
    [offers],
  );
  const titles = [...new Set(base.map((r) => r.o.job_title))].slice(0, 5);
  const bench = useQueries({
    queries: titles.map((t) => ({
      queryKey: ["benchmark", { job_title: t, currency: "INR" }],
      queryFn: () => Analytics.benchmark({ job_title: t, currency: "INR" }),
      retry: false,
      staleTime: 10 * 60_000,
    })),
  });
  const median = new Map<string, number>();
  bench.forEach((b, i) => {
    if (b.data && !b.data.suppressed && b.data.median != null) median.set(titles[i], b.data.median);
  });
  const bars: PayBar[] = base.map(({ o, split }) => ({
    key: o.id,
    name: companyOf(o),
    total: split!.total,
    fixed: split!.fixed,
    variable: split!.variable,
    median: median.get(o.job_title) ?? null,
  }));
  return (
    <SectionCard
      eyebrow="Compensation"
      title="Compare pay"
      loading={loading}
      skeleton={<Skeleton className="mx-6 mb-6 h-72" />}
      empty={
        bars.length === 0 ? (
          <p className="text-sm text-slate">
            None of your offers state a compensation figure in INR yet, so there is nothing to compare.
          </p>
        ) : undefined
      }
      action={
        <Link href="/candidate/compare" className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
          Compare <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="pt-6">
        <PayChart bars={bars} />
      </div>
    </SectionCard>
  );
}
