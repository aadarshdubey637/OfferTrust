"use client";

import { TrendingUp } from "lucide-react";
import { TrendChart } from "@/components/dashboard/lazy";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/shared/page";
import { ApiError } from "@/lib/api/client";
import { useTrends } from "@/lib/hooks/queries";

const SERIES = [
  { key: "offers_created", label: "Offers created", color: "var(--color-info)" },
  { key: "verified", label: "Verified", color: "var(--color-brand)" },
  { key: "issuer_issued", label: "Issued by companies", color: "var(--color-warn)" },
  { key: "candidate_submitted", label: "Submitted by candidates", color: "var(--color-slate)" },
] as const;

/** Recruitment trends over the last six months. Aggregates only; small groups are suppressed by the API. */
export function TrendsPanel() {
  const trends = useTrends(6);
  const unavailable = trends.error instanceof ApiError && trends.error.status === 404;
  const months = trends.data?.months ?? [];
  const data = months.map((m) => ({ ...m, name: m.month }));
  return (
    <SectionCard
      className="mb-6"
      title="Recruitment trends"
      description="Offers per month, last 6 months. Aggregate counts only."
      loading={trends.isLoading}
      error={unavailable ? undefined : trends.error}
      onRetry={() => trends.refetch()}
      empty={
        unavailable || months.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="h-6 w-6" />}
            title={unavailable ? "Trends are not available yet" : "No trend data yet"}
            message="Monthly trends appear once offers have been created."
          />
        ) : undefined
      }
    >
      <TrendChart data={data} series={SERIES} label="Offers per month by verification and source" />
    </SectionCard>
  );
}
