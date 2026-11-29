"use client";

import { AlertTriangle, ShieldCheck, ShieldX } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/dashboard/section-card";
import { SegmentBar } from "@/components/dashboard/segment-bar";
import { Mono, Pill, Skeleton } from "@/components/ui/misc";
import type { Offer } from "@/lib/api/types";
import { ageInDays } from "@/lib/dashboard";
import { titleCase } from "@/lib/format";
import type { useAdminDashboard, useCases, useSignals } from "@/lib/hooks/queries";

type Dash = ReturnType<typeof useAdminDashboard>;
type Cases = ReturnType<typeof useCases>;
type Signals = ReturnType<typeof useSignals>;
interface Chain {
  isLoading: boolean;
  data?: { chain?: { valid: boolean; checked: number } | null };
}

const link = "text-sm font-semibold text-brand";
const quiet = (t: string) => <p className="text-sm text-slate">{t}</p>;

export function QueueCard({
  q,
  oldest,
}: {
  q: { isLoading: boolean; error: unknown; refetch: () => unknown };
  oldest: Offer[];
}) {
  return (
    <SectionCard
      eyebrow="Queue"
      title="Oldest pending"
      description="Queue age, oldest first"
      padded={false}
      loading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      empty={oldest.length === 0 ? quiet("The queue is empty.") : undefined}
      action={
        <Link href="/admin/verifications" className={link}>
          Open queue
        </Link>
      }
    >
      <ul className="divide-y divide-line border-t border-line">
        {oldest.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-3 px-6 py-3 text-sm">
            <span className="min-w-0 truncate">
              <span className="font-medium text-ink">{o.job_title}</span> <Mono>{o.offertrust_id}</Mono>
            </span>
            <Pill tone={ageInDays(o.created_at) >= 3 ? "warn" : "neutral"}>
              {ageInDays(o.created_at) < 1 ? "New today" : `${ageInDays(o.created_at)}d waiting`}
            </Pill>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

export function CasesCard({ cases }: { cases: Cases }) {
  return (
    <SectionCard
      eyebrow="Investigations"
      title="Open cases"
      padded={false}
      loading={cases.isLoading}
      error={cases.error}
      onRetry={() => cases.refetch()}
      empty={cases.data?.items.length === 0 ? quiet("No open investigations.") : undefined}
      action={
        <Link href="/admin/investigations" className={link}>
          All cases
        </Link>
      }
    >
      <ul className="divide-y divide-line border-t border-line">
        {cases.data?.items.map((c) => (
          <li key={c.id}>
            <Link
              href={`/admin/investigations/${c.id}`}
              className="flex items-center justify-between gap-3 px-6 py-3 text-sm hover:bg-muted"
            >
              <Mono>{c.case_number}</Mono>
              <span className="text-slate">Opened {ageInDays(c.created_at)}d ago · Review →</span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

export function SignalsCard({ sig }: { sig: Signals }) {
  return (
    <SectionCard
      eyebrow="Signals"
      title="Fraud signals"
      description="Leads for human review — never findings. Pseudonymous and explainable."
      padded={false}
      loading={sig.isLoading}
      error={sig.error}
      onRetry={() => sig.refetch()}
      empty={sig.data?.items.length === 0 ? quiet("No open signals.") : undefined}
      action={
        <Link href="/admin/blacklist" className={link}>
          Review all
        </Link>
      }
    >
      <ul className="divide-y divide-line border-t border-line">
        {sig.data?.items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-6 py-4">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                <AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" />
                {titleCase(s.signal_type)}
              </p>
              <p className="mt-0.5 text-[13px] text-slate">{s.explanation}</p>
            </div>
            <Pill tone={s.confidence === "HIGH" ? "bad" : "warn"}>{titleCase(s.confidence)} confidence</Pill>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

export function ChainCard({ chain }: { chain: Chain }) {
  const c = chain.data?.chain;
  const broken = c?.valid === false;
  const Icon = broken ? ShieldX : ShieldCheck;
  return (
    <SectionCard
      eyebrow="Audit trail"
      title="Chain integrity"
      description="Every audit entry is hash-linked to the one before it."
      loading={chain.isLoading}
      skeleton={<Skeleton className="mx-6 mb-6 h-10" />}
      action={
        <Link href="/admin/audit" className={link}>
          Audit log
        </Link>
      }
    >
      <p
        className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium ${broken ? "bg-bad-soft text-bad" : "bg-ok-soft text-ok"}`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {c
          ? c.valid
            ? `Audit chain intact: ${c.checked} entries verified`
            : "Audit chain broken: investigate immediately"
          : "Audit chain status unavailable"}
      </p>
    </SectionCard>
  );
}

export function WorkloadCard({ d }: { d: Dash }) {
  const x = d.data;
  return (
    <SectionCard
      eyebrow="Workload"
      title="Review workload"
      description={
        x ? `Everything waiting on a human · ${x.offers_total} offers in total` : "Everything waiting on a human"
      }
      loading={d.isLoading}
      error={d.error}
      onRetry={() => d.refetch()}
    >
      {x && (
        <SegmentBar
          label="Review workload"
          segments={[
            { label: "Offers to review", value: x.offers_needing_review, color: "bg-warn" },
            { label: "Awaiting issuer", value: x.offers_awaiting_issuer, color: "bg-info" },
            { label: "Organizations", value: x.organizations_pending, color: "bg-brand" },
            { label: "Open reports", value: x.reports_open, color: "bg-bad" },
            { label: "Appeals", value: x.appeals_pending, color: "bg-ink" },
            { label: "Flags due", value: x.flags_due_for_review, color: "bg-slate" },
          ]}
        />
      )}
    </SectionCard>
  );
}
