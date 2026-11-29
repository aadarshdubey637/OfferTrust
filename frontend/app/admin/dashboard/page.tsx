"use client";

import { useQuery } from "@tanstack/react-query";
import { FileSearch, ListChecks, ShieldQuestion } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CasesCard, ChainCard, QueueCard, SignalsCard, WorkloadCard } from "@/components/admin/dashboard/cards";
import { HeroPanel } from "@/components/shared/hero-banner";
import { ErrorState } from "@/components/shared/page";
import { LinkButtonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Admin } from "@/lib/api/endpoints";
import { ageInDays } from "@/lib/dashboard";
import { greeting } from "@/lib/format";
import { useAdminDashboard, useCases, useMe, useProfile, useSignals } from "@/lib/hooks/queries";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function AdminDashboard() {
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const d = useAdminDashboard();
  const sig = useSignals({ status: "OPEN", limit: 5 });
  const x = d.data;
  const openCases = useCases({ status: "OPEN", limit: 5 });
  const pending = useQuery({ queryKey: ["admin", "pending-aging"], queryFn: () => Admin.pendingOffers({ limit: 50 }) });
  const chain = useQuery({
    queryKey: ["admin", "audit-chain"],
    queryFn: () => Admin.audit({ limit: 1, verify: true }),
  });
  const [now] = useState(() => Date.now());
  const oldest = [...(pending.data?.items ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).slice(0, 5);
  const name = profile?.full_name?.split(" ")[0] ?? me?.email.split("@")[0] ?? "";

  let sentence = "Loading the review queue…";
  if (x) {
    const n = x.offers_needing_review;
    if (n === 0) sentence = "No verifications are waiting. The queue is clear.";
    else {
      const age = oldest[0] ? ageInDays(oldest[0].created_at, now) : null;
      const ageText =
        age === null
          ? ""
          : age < 1
            ? "; the oldest arrived today"
            : `; the oldest is ${plural(age, "day", "days")} old`;
      sentence = `${plural(n, "verification is", "verifications are")} waiting${ageText}.`;
    }
  } else if (d.error) sentence = "Operational overview";
  const stat = (v: number | undefined) => (d.isLoading || v === undefined ? null : v);

  return (
    <>
      <HeroPanel
        eyebrow="Investigation workspace"
        title={`${greeting()}, ${name}.`}
        subtitle={sentence}
        actions={
          <>
            <Link href="/admin/verifications" className={LinkButtonClass("cream")}>
              <ListChecks className="h-4 w-4" aria-hidden="true" /> Review queue
            </Link>
            <Link href="/admin/investigations" className={LinkButtonClass("onDark")}>
              <FileSearch className="h-4 w-4" aria-hidden="true" /> Open investigations
            </Link>
          </>
        }
        statsLabel="Work waiting on reviewers"
        stats={[
          { label: "Pending verifications", value: stat(x?.offers_needing_review), highlight: true },
          { label: "Open cases", value: stat(x?.cases_open) },
          { label: "Appeals", value: stat(x?.appeals_pending) },
          { label: "Flags", value: stat(x?.active_flags) },
        ]}
      />
      {d.error && (
        <Card className="mb-6">
          <ErrorState error={d.error} onRetry={() => d.refetch()} />
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <QueueCard q={pending} oldest={oldest} />
        <CasesCard cases={openCases} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <SignalsCard sig={sig} />
        <div className="grid content-start gap-6">
          <ChainCard chain={chain} />
          <WorkloadCard d={d} />
        </div>
      </div>
      <p className="mt-6 flex items-center gap-2 text-xs text-slate">
        <ShieldQuestion className="h-4 w-4" aria-hidden="true" /> Human review required. No automated score can flag a
        person or organization.
      </p>
    </>
  );
}
