"use client";

import { FileText, PlusCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CountBarChart } from "@/components/dashboard/lazy";
import { SegmentBar } from "@/components/dashboard/segment-bar";
import { SectionCard } from "@/components/dashboard/section-card";
import { IssuerReviewDrawer } from "@/components/company/issuer-review";
import { RecentOffers } from "@/components/company/recent-offers";
import { HeroPanel } from "@/components/shared/hero-banner";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { Button, LinkButtonClass } from "@/components/ui/button";
import type { Offer } from "@/lib/api/types";
import { countBy, toChartRows } from "@/lib/dashboard";
import { greeting, titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useMe, useMembers, useOffers, useProfile } from "@/lib/hooks/queries";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function CompanyDashboard() {
  const [reviewing, setReviewing] = useState<Offer | null>(null);
  const org = useActiveOrg();
  const { data: me } = useMe();
  const { data: profile } = useProfile();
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
  const loading = offers.isLoading;
  const name = profile?.full_name?.split(" ")[0] ?? me?.email.split("@")[0] ?? "";
  const team = members.data ? ` across a team of ${members.data.total}` : "";
  const sentence = loading
    ? "Loading your offers…"
    : items.length === 0
      ? "Issue authentic offers, confirm candidate-submitted letters and keep an accurate record."
      : `${plural(items.length, "offer", "offers")} on record${team}; ${verified} verified and ${plural(awaiting.length, "letter needs", "letters need")} your confirmation.`;
  const stat = (v: number) => (loading ? null : v);

  return (
    <>
      <HeroPanel
        eyebrow="Company verification workspace"
        title={`${greeting()}${name ? `, ${name}` : ""}.`}
        subtitle={sentence}
        actions={
          <>
            <Link href="/company/offers/create" className={LinkButtonClass("cream")}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" /> Issue an offer
            </Link>
            <Link href="/company/offers" className={LinkButtonClass("onDark")}>
              <FileText className="h-4 w-4" aria-hidden="true" /> All offers
            </Link>
          </>
        }
        statsLabel="Offer summary"
        stats={[
          { label: "Offers issued", value: stat(issued) },
          { label: "Offers verified", value: stat(verified) },
          { label: "Pending confirmations", value: stat(awaiting.length), highlight: true },
          { label: "Active offers", value: stat(activeOffers) },
        ]}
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

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          eyebrow="Offers"
          title="Offers by lifecycle"
          description="Offered, accepted, joined and more"
          loading={loading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={lifecycle.length === 0 ? <p className="text-sm text-slate">No offers yet.</p> : undefined}
        >
          <CountBarChart data={lifecycle} label="Offers by lifecycle status" horizontal />
        </SectionCard>
        <SectionCard
          eyebrow="Verification"
          title="Verification status"
          description="Where your offers stand"
          loading={loading}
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
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <SectionCard
          eyebrow="Action needed"
          title="Needs your confirmation"
          description="A candidate says these offers came from your organization. Confirm or deny them."
          padded={false}
          loading={loading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={
            awaiting.length === 0 ? (
              <p className="text-sm text-slate">Nothing is waiting for your confirmation.</p>
            ) : undefined
          }
        >
          <ul className="divide-y divide-line px-6 pb-2">
            {awaiting.slice(0, 5).map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <span className="min-w-0">
                  <span className="font-semibold text-ink">{o.job_title}</span>
                  <span className="ml-2 text-[13px] text-slate">{o.candidate_name}</span>
                </span>
                <Button size="sm" variant="soft" onClick={() => setReviewing(o)}>
                  Review
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
        <RecentOffers
          className=""
          offers={items}
          loading={loading}
          error={offers.error}
          onRetry={() => offers.refetch()}
        />
      </div>
      <IssuerReviewDrawer offer={reviewing} onClose={() => setReviewing(null)} />
    </>
  );
}
