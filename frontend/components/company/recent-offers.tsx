"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/shared/page";
import { LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { Input, Select } from "@/components/ui/form";
import { Mono } from "@/components/ui/misc";
import type { Offer } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";

type SortKey = "newest" | "oldest" | "title";

/** Searchable, sortable list of the organization's most recent offers (client-side over the loaded page). */
export function RecentOffers({
  offers,
  loading,
  error,
  onRetry,
  className = "mt-6",
}: {
  offers: Offer[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const dq = useDebouncedValue(q.trim().toLowerCase(), 200);
  const rows = useMemo(() => {
    const filtered = dq
      ? offers.filter((o) =>
          [o.job_title, o.candidate_name, o.offertrust_id].some((v) => v?.toLowerCase().includes(dq)),
        )
      : offers;
    const sorted = [...filtered];
    if (sort === "title") sorted.sort((a, b) => a.job_title.localeCompare(b.job_title));
    else sorted.sort((a, b) => (a.created_at < b.created_at ? 1 : -1) * (sort === "newest" ? 1 : -1));
    return sorted.slice(0, 8);
  }, [offers, dq, sort]);

  return (
    <SectionCard
      className={className}
      eyebrow="Recent"
      title="Recent offers"
      padded={false}
      loading={loading}
      error={error}
      onRetry={onRetry}
      action={
        <Link href="/company/offers" className="text-[13px] font-medium text-brand">
          All offers
        </Link>
      }
      empty={
        offers.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No offers yet"
            message="Issued and candidate-submitted offers will appear here."
          />
        ) : undefined
      }
    >
      <div className="flex flex-wrap gap-2 border-y border-line px-6 py-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title, candidate or ID"
          aria-label="Search recent offers"
          className="max-w-xs"
        />
        <Select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="Sort offers"
          className="w-40"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="title">Job title A–Z</option>
        </Select>
      </div>
      {rows.length === 0 ? (
        <p className="px-6 py-5 text-sm text-slate">No offers match your search.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((o) => (
            <li key={o.id}>
              <Link
                href={`/company/offers/${o.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 hover:bg-muted"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{o.job_title}</p>
                  <p className="text-[13px] text-slate">
                    {o.candidate_name ?? "Candidate"} · <Mono>{o.offertrust_id}</Mono> · {formatDate(o.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <LifecycleBadge status={o.current_offer_status} />
                  <VerificationBadge status={o.verification_status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
