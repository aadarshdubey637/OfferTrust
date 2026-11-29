"use client";

import { ArrowRight, ScanSearch, SearchCheck, UserSearch } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { FunnelBars } from "@/components/dashboard/segment-bar";
import { SectionCard } from "@/components/dashboard/section-card";
import { Sparkline } from "@/components/dashboard/sparkline";
import { TrendChart } from "@/components/dashboard/lazy";
import { FirstRunGuide } from "@/components/hr/first-run-guide";
import { QuickVerify } from "@/components/hr/quick-verify";
import { HeroPanel } from "@/components/shared/hero-banner";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { EmptyState } from "@/components/shared/page";
import { ConsentBadge } from "@/components/shared/status";
import { LinkButtonClass } from "@/components/ui/button";
import { Mono, Pill } from "@/components/ui/misc";
import { countByDay } from "@/lib/dashboard";
import { formatDateTime, titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useHrRequests, useMe, useProfile, useVerificationRequests } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

const allLink = (href: string, label: string) => (
  <Link href={href} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand">
    {label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
  </Link>
);

export default function HrDashboard() {
  const router = useRouter();
  const tt = useAppT();
  const t = tt.hr;
  const org = useActiveOrg();
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const reqs = useVerificationRequests({ limit: 100 });
  const consents = useHrRequests({ limit: 100 });
  const items = useMemo(() => reqs.data?.items ?? [], [reqs.data]);
  const cons = useMemo(() => consents.data?.items ?? [], [consents.data]);
  const done = items.filter((r) => r.outcome === "OK").length;
  const pending = cons.filter((c) => c.status === "REQUESTED").length;
  const active = cons.filter((c) => c.status === "ACTIVE").length;
  const revoked = cons.filter((c) => c.status === "REVOKED").length;
  const approved = cons.filter((c) => ["ACTIVE", "REVOKED", "EXPIRED"].includes(c.status)).length;
  const daily = useMemo(
    () =>
      countByDay(
        items.map((r) => r.created_at),
        14,
      ),
    [items],
  );
  const loading = reqs.isLoading || consents.isLoading;
  const firstRun = !loading && items.length === 0 && cons.length === 0;
  const name = profile?.full_name?.split(" ")[0] ?? me?.email.split("@")[0] ?? "";
  const total = reqs.data?.total ?? items.length;
  const sentence = loading ? t.loading : firstRun ? t.firstRun : t.hero(done, total, pending);

  return (
    <>
      <HeroPanel
        eyebrow={t.eyebrow}
        title={tt.greeting(new Date().getHours(), name)}
        subtitle={sentence}
        actions={
          <>
            <Link href="/hr/verification" className={LinkButtonClass("cream")}>
              <ScanSearch className="h-4 w-4" aria-hidden="true" /> {t.verify}
            </Link>
            <Link href="/hr/candidates" className={LinkButtonClass("onDark")}>
              <UserSearch className="h-4 w-4" aria-hidden="true" /> {t.check}
            </Link>
          </>
        }
        statsLabel={t.statsLabel}
        stats={[
          { label: t.stats.requests, value: reqs.isLoading ? null : total },
          { label: t.stats.completed, value: reqs.isLoading ? null : done },
          { label: t.stats.pendingConsent, value: consents.isLoading ? null : pending, highlight: true },
          { label: t.stats.active, value: consents.isLoading ? null : active },
        ]}
      />
      {org.isLoading ? null : org.active ? (
        <div className="mb-6">
          <OrgSummaryCard
            name={org.active.display_name}
            legal={org.active.legal_name}
            domain={org.active.official_domain}
            status={org.active.verification_status}
            expires={org.active.verification_expires_at}
          />
        </div>
      ) : (
        <div className="mb-6">
          <p className="mb-3 rounded-xl border border-warn-line bg-warn-soft p-4 text-sm text-warn-ink">{t.noOrg}</p>
          <CreateOrganizationCard onCreated={() => router.refresh()} />
        </div>
      )}
      {firstRun && <FirstRunGuide />}

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          eyebrow={t.recent.eyebrow}
          title={t.recent.title}
          padded={false}
          action={allLink("/hr/requests", t.all)}
          loading={reqs.isLoading}
          error={reqs.error}
          onRetry={() => reqs.refetch()}
          empty={items.length === 0 ? <p className="text-sm text-slate">{t.recent.none}</p> : undefined}
        >
          <ul className="divide-y divide-line px-6 pb-2">
            {items.slice(0, 5).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <Mono>{r.credential_ref}</Mono>
                  <p className="text-xs text-slate">
                    {formatDateTime(r.created_at)} · {titleCase(r.context)}
                  </p>
                </div>
                <Pill tone={r.outcome === "OK" ? "ok" : r.outcome === "NOT_FOUND" ? "neutral" : "warn"}>
                  {titleCase(r.outcome) /* API enum: not translated */}
                </Pill>
              </li>
            ))}
          </ul>
        </SectionCard>
        <SectionCard
          eyebrow={t.funnel.eyebrow}
          title={t.funnel.title}
          description={t.funnel.text}
          loading={consents.isLoading}
          error={consents.error}
          onRetry={() => consents.refetch()}
          empty={cons.length === 0 ? <p className="text-sm text-slate">{t.funnel.none}</p> : undefined}
        >
          <FunnelBars
            steps={[
              { label: t.funnel.requested, value: cons.length },
              { label: t.funnel.approved, value: approved },
              { label: t.funnel.activeNow, value: active },
              { label: t.funnel.revoked, value: revoked },
            ]}
          />
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <SectionCard
          eyebrow={t.verifyCard.eyebrow}
          title={t.verifyCard.title}
          description={t.verifyCard.text}
          padded={false}
        >
          <QuickVerify />
          <div className="flex flex-wrap gap-2 border-t border-line px-6 py-4">
            <Link href="/hr/candidates" className={LinkButtonClass("outline", "sm")}>
              {t.verifyCard.otherOffers}
            </Link>
            <Link href="/hr/consent" className={LinkButtonClass("outline", "sm")}>
              {t.verifyCard.authorized}
            </Link>
          </div>
        </SectionCard>
        <SectionCard
          eyebrow={t.activity.eyebrow}
          title={t.activity.title}
          description={t.activity.text}
          loading={reqs.isLoading}
          error={reqs.error}
          onRetry={() => reqs.refetch()}
          empty={
            items.length === 0 ? (
              <EmptyState
                icon={<SearchCheck className="h-6 w-6" />}
                title={t.activity.emptyTitle}
                message={t.activity.emptyText}
              />
            ) : undefined
          }
          action={<Sparkline values={daily.map((d) => d.value)} />}
        >
          <TrendChart
            data={daily}
            series={[{ key: "value", label: t.activity.series, color: "var(--color-brand)" }]}
            label={t.activity.chart}
            height={200}
          />
        </SectionCard>
      </div>
      {cons.length > 0 && (
        <SectionCard
          className="mt-6"
          eyebrow={t.recentConsent.eyebrow}
          title={t.recentConsent.title}
          padded={false}
          action={allLink("/hr/consent", t.all)}
        >
          <ul className="divide-y divide-line px-6 pb-2">
            {cons.slice(0, 4).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="truncate text-ink">{c.purpose}</span>
                <ConsentBadge status={c.status} perspective="hr" />
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}
