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
import { titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useMe, useMembers, useOffers, useProfile } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

export default function CompanyDashboard() {
  const [reviewing, setReviewing] = useState<Offer | null>(null);
  const tt = useAppT();
  const t = tt.company;
  const lifecycleLabels: Readonly<Record<string, string>> = tt.status.lifecycle;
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
    (s) => lifecycleLabels[s] ?? titleCase(s),
  );
  const verifiedOrg = org.active?.verification_status === "VERIFIED";
  const loading = offers.isLoading;
  const name = profile?.full_name?.split(" ")[0] ?? me?.email.split("@")[0] ?? "";
  const team = members.data ? members.data.total : null;
  const sentence = loading
    ? t.loading
    : items.length === 0
      ? t.empty
      : t.hero(items.length, team, verified, awaiting.length);
  const stat = (v: number) => (loading ? null : v);

  return (
    <>
      <HeroPanel
        eyebrow={t.eyebrow}
        title={tt.greeting(new Date().getHours(), name)}
        subtitle={sentence}
        actions={
          <>
            <Link href="/company/offers/create" className={LinkButtonClass("cream")}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" /> {t.issue}
            </Link>
            <Link href="/company/offers" className={LinkButtonClass("onDark")}>
              <FileText className="h-4 w-4" aria-hidden="true" /> {t.all}
            </Link>
          </>
        }
        statsLabel={t.statsLabel}
        stats={[
          { label: t.stats.issued, value: stat(issued) },
          { label: t.stats.verified, value: stat(verified) },
          { label: t.stats.pending, value: stat(awaiting.length), highlight: true },
          { label: t.stats.active, value: stat(activeOffers) },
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
              {t.awaitingOrg}{" "}
              <Link href="/company/verification" className="font-semibold underline">
                {t.completeVerification}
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
          eyebrow={t.lifecycle.eyebrow}
          title={t.lifecycle.title}
          description={t.lifecycle.text}
          loading={loading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={lifecycle.length === 0 ? <p className="text-sm text-slate">{t.noOffers}</p> : undefined}
        >
          <CountBarChart data={lifecycle} label={t.lifecycle.chart} horizontal />
        </SectionCard>
        <SectionCard
          eyebrow={t.verification.eyebrow}
          title={t.verification.title}
          description={t.verification.text}
          loading={loading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={items.length === 0 ? <p className="text-sm text-slate">{t.noOffers}</p> : undefined}
        >
          <SegmentBar
            label={t.verification.chart}
            segments={[
              { label: t.verification.verified, value: verified, color: "bg-ok" },
              { label: t.verification.awaiting, value: awaiting.length, color: "bg-warn" },
              { label: t.verification.rejected, value: rejected, color: "bg-bad" },
              {
                label: t.verification.other,
                value: Math.max(0, items.length - verified - awaiting.length - rejected),
                color: "bg-slate",
              },
            ]}
          />
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <SectionCard
          eyebrow={t.confirm.eyebrow}
          title={t.confirm.title}
          description={t.confirm.text}
          padded={false}
          loading={loading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          empty={awaiting.length === 0 ? <p className="text-sm text-slate">{t.confirm.none}</p> : undefined}
        >
          <ul className="divide-y divide-line px-6 pb-2">
            {awaiting.slice(0, 5).map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                <span className="min-w-0">
                  <span className="font-semibold text-ink">{o.job_title}</span>
                  <span className="ml-2 text-[13px] text-slate">{o.candidate_name}</span>
                </span>
                <Button size="sm" variant="soft" onClick={() => setReviewing(o)}>
                  {t.confirm.review}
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
