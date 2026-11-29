"use client";

import { HeroBanner } from "@/components/shared/hero-banner";
import { AlertTriangle, Building2, FileSearch, Flag, Gavel, ListChecks, ShieldQuestion } from "lucide-react";
import Link from "next/link";
import { ErrorState, StatCard, TableSkeleton } from "@/components/shared/page";
import { Card, CardHeader } from "@/components/ui/card";
import { Pill } from "@/components/ui/misc";
import { formatDateTime, titleCase } from "@/lib/format";
import { useAdminDashboard, useSignals } from "@/lib/hooks/queries";

export default function AdminDashboard() {
  const d = useAdminDashboard();
  const sig = useSignals({ status: "OPEN", limit: 5 });
  const x = d.data;
  return (
    <>
      <HeroBanner
        title="Investigation workspace"
        subtitle={x ? `Operational overview · updated ${formatDateTime(x.generated_at)}` : "Operational overview"}
      />
      {d.error ? (
        <Card>
          <ErrorState error={d.error} onRetry={() => d.refetch()} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link href="/admin/verifications">
            <StatCard
              label="Pending verification"
              value={x?.offers_needing_review}
              loading={d.isLoading}
              icon={<ListChecks className="h-5 w-5" />}
              tone="warn"
              hint={x ? `${x.offers_awaiting_issuer} awaiting issuer` : undefined}
            />
          </Link>
          <Link href="/admin/organizations">
            <StatCard
              label="Pending organizations"
              value={x?.organizations_pending}
              loading={d.isLoading}
              icon={<Building2 className="h-5 w-5" />}
              tone="warn"
            />
          </Link>
          <Link href="/admin/fraud">
            <StatCard
              label="Open reports"
              value={x?.reports_open}
              loading={d.isLoading}
              icon={<Flag className="h-5 w-5" />}
              tone="bad"
            />
          </Link>
          <Link href="/admin/investigations">
            <StatCard
              label="Open investigations"
              value={x?.cases_open}
              loading={d.isLoading}
              icon={<FileSearch className="h-5 w-5" />}
            />
          </Link>
          <Link href="/admin/appeals">
            <StatCard
              label="Appeals pending"
              value={x?.appeals_pending}
              loading={d.isLoading}
              icon={<Gavel className="h-5 w-5" />}
              tone="warn"
            />
          </Link>
          <Link href="/admin/blacklist">
            <StatCard
              label="Active restricted records"
              value={x?.active_flags}
              loading={d.isLoading}
              icon={<ShieldQuestion className="h-5 w-5" />}
              hint={x ? `${x.flags_due_for_review} due for review` : undefined}
            />
          </Link>
          <StatCard
            label="Total offers"
            value={x?.offers_total}
            loading={d.isLoading}
            icon={<ListChecks className="h-5 w-5" />}
          />
        </div>
      )}
      <Card className="mt-6">
        <CardHeader
          title="Fraud intelligence signals"
          description="Leads for human review — never findings. Pseudonymous and explainable."
          action={
            <Link href="/admin/blacklist" className="text-[13px] font-medium text-brand">
              Review all
            </Link>
          }
        />
        {sig.isLoading ? (
          <TableSkeleton rows={2} />
        ) : sig.data?.items.length === 0 ? (
          <p className="p-5 text-sm text-slate">No open signals.</p>
        ) : (
          <ul className="divide-y divide-line">
            {sig.data?.items.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-navy">
                    <AlertTriangle className="h-4 w-4 text-warn" />
                    {titleCase(s.signal_type)}
                  </p>
                  <p className="mt-0.5 text-[13px] text-slate">{s.explanation}</p>
                </div>
                <Pill tone={s.confidence === "HIGH" ? "bad" : "warn"}>{titleCase(s.confidence)} confidence</Pill>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-4 flex items-center gap-2 text-xs text-slate">
        <ShieldQuestion className="h-4 w-4" /> Human review required. No automated score can flag a person or
        organization.
      </p>
    </>
  );
}
