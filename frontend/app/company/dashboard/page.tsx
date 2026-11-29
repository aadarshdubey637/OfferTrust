"use client";

import { CountBarChart } from "@/components/dashboard/lazy";
import { SegmentBar } from "@/components/dashboard/segment-bar";
import { SectionCard } from "@/components/dashboard/section-card";
import { IssuerReviewDrawer } from "@/components/company/issuer-review";
import { RecentOffers } from "@/components/company/recent-offers";
import { HeroBanner } from "@/components/shared/hero-banner";
import { FileText, Hourglass, PlusCircle, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { StatCard } from "@/components/shared/page";
import { LinkButtonClass } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import type { Offer } from "@/lib/api/types";
import { countBy, toChartRows } from "@/lib/dashboard";
import { titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useMembers, useOffers } from "@/lib/hooks/queries";

export default function CompanyDashboard() {
  const [reviewing, setReviewing] = useState<Offer | null>(null);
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
  const rejected = items.filter((o) => ["REJECTED", "DISPUTED"].includes(o.verification_status)).length;
  const lifecycle = toChartRows(
    countBy(items, (o) => o.current_offer_status),
    titleCase,
  );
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
            <p role="alert" className="rounded-xl border border-warn-line bg-warn-soft p-4 text-sm text-warn-ink">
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
        <SectionCard
          className="mt-6"
          title="Needs your confirmation"
          description="A candidate says these offers came from your organization. Confirm or deny them."
          padded={false}
        >
          <ul className="divide-y divide-line">
            {awaiting.slice(0, 5).map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
                <span>
                  <span className="font-medium text-navy">{o.job_title}</span>
                  <span className="ml-2 text-[13px] text-slate">{o.candidate_name}</span>
                </span>
                <Button size="sm" variant="soft" onClick={() => setReviewing(o)}>
                  Review
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Verification status"
          description="Where your offers stand"
          loading={offers.isLoading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={items.length === 0 ? <p className="text-sm text-slate">No offers yet.</p> : undefined}
        >
          <SegmentBar
            label="Offers by verification status"
            segments={[
              { label: "Verified", value: verified, color: "bg-ok" },
              { label: "Awaiting confirmation", value: awaiting.length, color: "bg-warn" },
              { label: "Rejected or disputed", value: rejected, color: "bg-bad" },
              {
                label: "Other",
                value: Math.max(0, items.length - verified - awaiting.length - rejected),
                color: "bg-slate",
              },
            ]}
          />
        </SectionCard>
        <SectionCard
          title="Offers by lifecycle"
          description="Offered, accepted, joined and more"
          loading={offers.isLoading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={lifecycle.length === 0 ? <p className="text-sm text-slate">No offers yet.</p> : undefined}
        >
          <CountBarChart data={lifecycle} label="Offers by lifecycle status" horizontal />
        </SectionCard>
      </div>

      <RecentOffers offers={items} loading={offers.isLoading} error={offers.error} onRetry={() => offers.refetch()} />
      <IssuerReviewDrawer offer={reviewing} onClose={() => setReviewing(null)} />
    </>
  );
}
