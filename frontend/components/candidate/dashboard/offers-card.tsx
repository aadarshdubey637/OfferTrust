import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { CtcBar } from "@/components/dashboard/ctc-bar";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState, TableSkeleton } from "@/components/shared/page";
import { useStatusLabel, VerificationBadge } from "@/components/shared/status";
import { LinkButtonClass } from "@/components/ui/button";
import { Mono, Pill, Table, Td, Th } from "@/components/ui/misc";
import type { Offer } from "@/lib/api/types";
import { splitCtc } from "@/lib/candidate-dashboard";
import { titleCase } from "@/lib/format";
import { useAppT } from "@/lib/i18n/language-provider";

/** Company name as the candidate knows it, never invented. */
export const companyOf = (o: Offer) => o.organization_name ?? o.claimed_company_name ?? "Company not linked";

/** "Your offers" table: company and role, CTC bar, verification and lifecycle status. Rows open the quick view. */
export function OffersCard({
  loading,
  error,
  onRetry,
  items,
  onSelect,
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  items: Offer[];
  onSelect: (offer: Offer) => void;
}) {
  const { offers: t, upload } = useAppT().candidate;
  const lifecycle = useStatusLabel("lifecycle");
  const rows = items.slice(0, 8).map((o) => ({ o, split: splitCtc(o.compensation) }));
  const max = Math.max(0, ...rows.map((r) => r.split?.total ?? 0));
  return (
    <SectionCard
      eyebrow={t.eyebrow}
      title={t.title}
      padded={false}
      loading={loading}
      skeleton={<TableSkeleton rows={4} />}
      error={error}
      onRetry={onRetry}
      empty={
        items.length === 0 ? (
          <EmptyState
            title={t.emptyTitle}
            message={t.emptyText}
            action={
              <Link href="/candidate/upload" className={LinkButtonClass("primary", "sm")}>
                <Plus className="h-4 w-4" /> {upload}
              </Link>
            }
          />
        ) : undefined
      }
      action={
        <Link href="/candidate/offers" className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
          {t.viewAll} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="px-2 pb-3">
        <Table className="max-h-none">
          <thead>
            <tr>
              <Th>{t.company}</Th>
              <Th>{t.ctc}</Th>
              <Th>{t.verification}</Th>
              <Th>{t.status}</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ o, split }) => (
              <tr key={o.id}>
                <Td className="py-4">
                  <button
                    onClick={() => onSelect(o)}
                    className="text-left font-semibold text-ink hover:text-brand hover:underline"
                    aria-label={`Quick view: ${o.job_title} at ${companyOf(o)}`}
                  >
                    {companyOf(o)}
                  </button>
                  <p className="text-xs text-slate">
                    {o.job_title} · <Mono className="text-xs">{o.offertrust_id}</Mono>
                  </p>
                </Td>
                <Td className="w-[30%] py-4">
                  <CtcBar split={split} max={max} emptyLabel={t.noCtc} />
                </Td>
                <Td className="py-4">
                  <VerificationBadge status={o.verification_status} />
                </Td>
                <Td className="py-4">
                  <Pill>{lifecycle(o.current_offer_status, titleCase(o.current_offer_status))}</Pill>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </SectionCard>
  );
}
