import { Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/page";
import { LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { LinkButtonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { Offer } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const CHIPS = [
  ["All", ""],
  ["Verified", "VERIFIED"],
  ["Needs review", "NEEDS_REVIEW"],
  ["Offered", "OFFERED"],
] as const;

/** "My offers" card with filter chips and a quick-view offer list. */
export function OffersCard({
  chip,
  onChipChange,
  loading,
  error,
  onRetry,
  items,
  shown,
  onSelect,
}: {
  chip: string;
  onChipChange: (chip: string) => void;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  items: Offer[];
  shown: Offer[];
  onSelect: (offer: Offer) => void;
}) {
  return (
    <Card>
      <CardHeader
        title="My offers"
        description="Select an offer for a quick view"
        action={
          <Link href="/candidate/offers" className="text-sm font-semibold text-brand">
            View all
          </Link>
        }
      />
      <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3" role="group" aria-label="Filter offers">
        {CHIPS.map(([l, v]) => (
          <button
            key={l}
            onClick={() => onChipChange(v)}
            aria-pressed={chip === v}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold",
              chip === v ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-muted",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {loading ? (
        <TableSkeleton rows={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : items.length === 0 ? (
        <EmptyState
          title="No offers have been uploaded yet"
          message="Upload an offer letter to start verification."
          action={
            <Link href="/candidate/upload" className={LinkButtonClass("primary", "sm")}>
              <Plus className="h-4 w-4" /> Upload offer letter
            </Link>
          }
        />
      ) : shown.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate">No offers match this filter.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.slice(0, 8).map((o) => (
            <li key={o.id}>
              <button
                onClick={() => onSelect(o)}
                className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-surface-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">{o.job_title}</span>
                  <span className="text-sm text-slate">
                    {o.organization_name ?? o.claimed_company_name ?? "Company not linked"} ·{" "}
                    {formatDate(o.issue_date ?? o.created_at)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <LifecycleBadge status={o.current_offer_status} />
                  <VerificationBadge status={o.verification_status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
