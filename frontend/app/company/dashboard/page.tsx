"use client";

import { HeroBanner } from "@/components/shared/hero-banner";
import { FileText, Hourglass, PlusCircle, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { EmptyState, ErrorState, StatCard, TableSkeleton } from "@/components/shared/page";
import { LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { LinkButtonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Mono } from "@/components/ui/misc";
import { formatDate } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useMembers, useOffers } from "@/lib/hooks/queries";

export default function CompanyDashboard() {
  const org = useActiveOrg();
  const offers = useOffers({ limit: 100, sort: "-created_at", organization_id: org.active?.id });
  const members = useMembers(org.active?.id);
  const items = offers.data?.items ?? [];
  const issued = items.filter((o) => o.source === "ISSUER_ISSUED").length;
  const verified = items.filter((o) => o.verification_status === "VERIFIED").length;
  const awaiting = items.filter(
    (o) =>
      o.source === "CANDIDATE_SUBMITTED" &&
      ["ISSUER_CONFIRMATION_PENDING", "NEEDS_REVIEW"].includes(o.verification_status),
  );
  const activeOffers = items.filter((o) => ["OFFERED", "ACCEPTED", "AMENDED"].includes(o.current_offer_status)).length;
  const verifiedOrg = org.active?.verification_status === "VERIFIED";

  return (
    <>
      <HeroBanner
        title="Company verification workspace"
        subtitle="Issue authentic offers, confirm candidate-submitted letters and keep an accurate record."
        actions={
          <Link href="/company/offers/create" className={LinkButtonClass("primary")}>
            <PlusCircle className="h-4 w-4" /> Issue an offer
          </Link>
        }
      />
      {org.isLoading ? null : org.active ? (
        <div className="mb-6 space-y-3">
          <OrgSummaryCard
            name={org.active.display_name}
            legal={org.active.legal_name}
            domain={org.active.official_domain}
            status={org.active.verification_status}
            expires={org.active.verification_expires_at}
          />
          {!verifiedOrg && (
            <p role="alert" className="rounded-xl border border-[#efd9a8] bg-warn-soft p-4 text-sm text-warn-ink">
              Your organization is awaiting verification. Offers you issue stay unconfirmed and credentials can&apos;t
              be created until it&apos;s approved.{" "}
              <Link href="/company/verification" className="font-semibold underline">
                Complete verification
              </Link>
            </p>
          )}
        </div>
      ) : (
        <div className="mb-6">
          <CreateOrganizationCard onCreated={() => org.refetch()} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Offers issued"
          value={issued}
          loading={offers.isLoading}
          icon={<FileText className="h-5 w-5" />}
        />
        <StatCard
          label="Offers verified"
          value={verified}
          loading={offers.isLoading}
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="ok"
        />
        <StatCard
          label="Pending confirmations"
          value={awaiting.length}
          loading={offers.isLoading}
          icon={<Hourglass className="h-5 w-5" />}
          tone="warn"
          hint="Candidate-submitted offers naming you"
        />
        <StatCard
          label="Active offers"
          value={activeOffers}
          loading={offers.isLoading}
          icon={<Users className="h-5 w-5" />}
          hint={members.data ? `${members.data.total} team member(s)` : undefined}
        />
      </div>

      {awaiting.length > 0 && (
        <Card className="mt-6">
          <CardHeader
            title="Needs your confirmation"
            description="A candidate says these offers came from your organization. Confirm or deny them."
          />
          <ul className="divide-y divide-line">
            {awaiting.slice(0, 5).map((o) => (
              <li key={o.id}>
                <Link
                  href={`/company/offers/${o.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 hover:bg-[#FAFBFC]"
                >
                  <span>
                    <span className="font-medium text-navy">{o.job_title}</span>
                    <span className="ml-2 text-[13px] text-slate">{o.candidate_name}</span>
                  </span>
                  <span className="text-sm font-medium text-brand">Review →</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader
          title="Recent offers"
          action={
            <Link href="/company/offers" className="text-[13px] font-medium text-brand">
              All offers
            </Link>
          }
        />
        {offers.isLoading ? (
          <TableSkeleton rows={4} />
        ) : offers.error ? (
          <ErrorState error={offers.error} onRetry={() => offers.refetch()} compact />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No offers yet"
            message="Issued and candidate-submitted offers will appear here."
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.slice(0, 6).map((o) => (
              <li key={o.id}>
                <Link
                  href={`/company/offers/${o.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#FAFBFC]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-navy">{o.job_title}</p>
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
      </Card>
    </>
  );
}
