"use client";

import { ClipboardList, KeyRound, SearchCheck, ShieldCheck, UserCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { FunnelBars } from "@/components/dashboard/segment-bar";
import { SectionCard } from "@/components/dashboard/section-card";
import { Sparkline } from "@/components/dashboard/sparkline";
import { TrendChart } from "@/components/dashboard/lazy";
import { QuickVerify } from "@/components/hr/quick-verify";
import { HeroBanner } from "@/components/shared/hero-banner";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { EmptyState, StatCard } from "@/components/shared/page";
import { ConsentBadge } from "@/components/shared/status";
import { LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Mono, Pill } from "@/components/ui/misc";
import { countByDay } from "@/lib/dashboard";
import { formatDateTime, titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useHrRequests, useVerificationRequests } from "@/lib/hooks/queries";

const GUIDE = [
  {
    n: 1,
    title: "Verify a credential",
    text: "Paste the credential ID a candidate shared with you.",
    href: "/hr/verification",
  },
  {
    n: 2,
    title: "Ask for consent",
    text: "Request access to specific claims, per offer or across all offers.",
    href: "/hr/consent",
  },
  {
    n: 3,
    title: "Check other offers",
    text: "See whether a candidate holds other verified offers.",
    href: "/hr/candidates",
  },
] as const;

/** First-run checklist shown until the recruiter has any activity. */
function FirstRunGuide() {
  return (
    <Card className="mb-6">
      <CardBody>
        <h2 className="text-base font-semibold text-ink">Get started in three steps</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {GUIDE.map((g) => (
            <li key={g.n} className="rounded-xl border border-line p-4">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand text-xs font-semibold text-white">
                {g.n}
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">{g.title}</p>
              <p className="mt-1 text-[13px] text-slate">{g.text}</p>
              <Link href={g.href} className="mt-3 inline-block text-[13px] font-semibold text-brand">
                Open →
              </Link>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

export default function HrDashboard() {
  const router = useRouter();
  const org = useActiveOrg();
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
  const firstRun = !reqs.isLoading && !consents.isLoading && items.length === 0 && cons.length === 0;

  return (
    <>
      <HeroBanner
        title="Recruitment verification workspace"
        subtitle="Verify credentials, ask for candidate consent, and see only what you're authorized to see."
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
          <p className="mb-3 rounded-xl border border-warn-line bg-warn-soft p-4 text-sm text-warn-ink">
            You don&apos;t belong to an organization yet. Ask your company admin to add you, or register your
            organization below.
          </p>
          <CreateOrganizationCard onCreated={() => router.refresh()} />
        </div>
      )}
      {firstRun && <FirstRunGuide />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Verification requests"
          value={reqs.data?.total}
          loading={reqs.isLoading}
          icon={<ClipboardList className="h-5 w-5" />}
        />
        <StatCard
          label="Completed verifications"
          value={done}
          loading={reqs.isLoading}
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="ok"
        />
        <StatCard
          label="Pending consent"
          value={pending}
          loading={consents.isLoading}
          icon={<KeyRound className="h-5 w-5" />}
          tone="warn"
        />
        <StatCard
          label="Active authorizations"
          value={active}
          loading={consents.isLoading}
          icon={<UserCheck className="h-5 w-5" />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Verify a credential"
          description="Enter the credential ID the candidate shared."
          padded={false}
        >
          <QuickVerify />
          <div className="flex flex-wrap gap-2 border-t border-line px-5 py-4">
            <Link href="/hr/candidates" className={LinkButtonClass("outline", "sm")}>
              Check a candidate&apos;s other offers
            </Link>
            <Link href="/hr/consent" className={LinkButtonClass("outline", "sm")}>
              Authorized data
            </Link>
          </div>
        </SectionCard>
        <SectionCard
          title="Verification activity"
          description="Requests per day, last 14 days"
          loading={reqs.isLoading}
          error={reqs.error}
          onRetry={() => reqs.refetch()}
          empty={
            items.length === 0 ? (
              <EmptyState
                icon={<SearchCheck className="h-6 w-6" />}
                title="Your verification activity will appear here"
                message="Run your first verification to build a record."
              />
            ) : undefined
          }
          action={<Sparkline values={daily.map((d) => d.value)} />}
        >
          <TrendChart
            data={daily}
            series={[{ key: "value", label: "Requests", color: "var(--color-brand)" }]}
            label="Verification requests per day"
            height={200}
          />
        </SectionCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <SectionCard
          title="Consent funnel"
          description="How candidates respond to your requests"
          loading={consents.isLoading}
          error={consents.error}
          onRetry={() => consents.refetch()}
          empty={cons.length === 0 ? <p className="text-sm text-slate">No consent requests yet.</p> : undefined}
        >
          <FunnelBars
            steps={[
              { label: "Requested", value: cons.length },
              { label: "Approved", value: approved },
              { label: "Active now", value: active },
              { label: "Revoked", value: revoked },
            ]}
          />
        </SectionCard>
        <SectionCard
          title="Recent verification requests"
          padded={false}
          action={
            <Link href="/hr/requests" className="text-[13px] font-medium text-brand">
              All
            </Link>
          }
          loading={reqs.isLoading}
          error={reqs.error}
          onRetry={() => reqs.refetch()}
          empty={items.length === 0 ? <p className="text-sm text-slate">No requests yet.</p> : undefined}
        >
          <ul className="divide-y divide-line">
            {items.slice(0, 5).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <Mono>{r.credential_ref}</Mono>
                  <p className="text-xs text-slate">
                    {formatDateTime(r.created_at)} · {titleCase(r.context)}
                  </p>
                </div>
                <Pill tone={r.outcome === "OK" ? "ok" : r.outcome === "NOT_FOUND" ? "neutral" : "warn"}>
                  {titleCase(r.outcome)}
                </Pill>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
      {cons.length > 0 && (
        <SectionCard
          className="mt-6"
          title="Recent consent requests"
          padded={false}
          action={
            <Link href="/hr/consent" className="text-[13px] font-medium text-brand">
              All
            </Link>
          }
        >
          <ul className="divide-y divide-line">
            {cons.slice(0, 4).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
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
