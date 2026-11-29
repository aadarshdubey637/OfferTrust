"use client";

import { HeroBanner } from "@/components/shared/hero-banner";
import { ClipboardList, KeyRound, ScanSearch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState, ErrorState, StatCard, TableSkeleton } from "@/components/shared/page";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { ConsentBadge } from "@/components/shared/status";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Mono, Pill } from "@/components/ui/misc";
import { formatDateTime, titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useHrRequests, useVerificationRequests } from "@/lib/hooks/queries";

export default function HrDashboard() {
  const router = useRouter();
  const org = useActiveOrg();
  const reqs = useVerificationRequests({ limit: 100 });
  const consents = useHrRequests({ limit: 100 });
  const [cid, setCid] = useState("");
  const items = reqs.data?.items ?? [];
  const done = items.filter((r) => r.outcome === "OK").length;
  const pending = consents.data?.items.filter((c) => c.status === "REQUESTED").length ?? 0;
  const active = consents.data?.items.filter((c) => c.status === "ACTIVE").length ?? 0;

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
          <p className="mb-3 rounded-xl border border-[#efd9a8] bg-warn-soft p-4 text-sm text-warn-ink">
            You don&apos;t belong to an organization yet. Ask your company admin to add you, or register your
            organization below.
          </p>
          <CreateOrganizationCard onCreated={() => router.refresh()} />
        </div>
      )}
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
          icon={<ShieldCheck className="h-5 w-5" />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader title="Verify a credential" description="Enter the credential ID the candidate shared." />
          <CardBody>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (cid.trim()) router.push(`/hr/verification?credential=${encodeURIComponent(cid.trim())}`);
              }}
            >
              <Input
                value={cid}
                onChange={(e) => setCid(e.target.value)}
                placeholder="OTC-2026-…"
                aria-label="Credential ID"
                className="font-mono"
              />
              <Button type="submit">
                <ScanSearch className="h-4 w-4" /> Verify
              </Button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/hr/candidates" className={LinkButtonClass("outline", "sm")}>
                Check a candidate&apos;s other offers
              </Link>
              <Link href="/hr/consent" className={LinkButtonClass("outline", "sm")}>
                Authorized data
              </Link>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Recent verification requests"
            action={
              <Link href="/hr/requests" className="text-[13px] font-medium text-brand">
                All
              </Link>
            }
          />
          {reqs.isLoading ? (
            <TableSkeleton rows={3} />
          ) : reqs.error ? (
            <ErrorState error={reqs.error} onRetry={() => reqs.refetch()} compact />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" />}
              title="Your verification requests will appear here"
              message="Run your first verification to build a record."
            />
          ) : (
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
          )}
        </Card>
      </div>
      {consents.data && consents.data.items.length > 0 && (
        <Card className="mt-6">
          <CardHeader
            title="Recent consent requests"
            action={
              <Link href="/hr/consent" className="text-[13px] font-medium text-brand">
                All
              </Link>
            }
          />
          <ul className="divide-y divide-line">
            {consents.data.items.slice(0, 4).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="truncate text-ink">{c.purpose}</span>
                <ConsentBadge status={c.status} perspective="hr" />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
