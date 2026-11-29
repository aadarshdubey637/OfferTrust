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
import { useAdminDashboard, useCases, useMe, useProfile, useSignals } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

export default function AdminDashboard() {
  const tt = useAppT();
  const t = tt.admin;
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

  let sentence = t.loading;
  if (x) {
    const n = x.offers_needing_review;
    sentence = n === 0 ? t.clear : t.waiting(n, oldest[0] ? ageInDays(oldest[0].created_at, now) : null);
  } else if (d.error) sentence = t.overview;
  const stat = (v: number | undefined) => (d.isLoading || v === undefined ? null : v);

  return (
    <>
      <HeroPanel
        eyebrow={t.eyebrow}
        title={tt.greeting(new Date().getHours(), name)}
        subtitle={sentence}
        actions={
          <>
            <Link href="/admin/verifications" className={LinkButtonClass("cream")}>
              <ListChecks className="h-4 w-4" aria-hidden="true" /> {t.reviewQueue}
            </Link>
            <Link href="/admin/investigations" className={LinkButtonClass("onDark")}>
              <FileSearch className="h-4 w-4" aria-hidden="true" /> {t.investigations}
            </Link>
          </>
        }
        statsLabel={t.statsLabel}
        stats={[
          { label: t.stats.pending, value: stat(x?.offers_needing_review), highlight: true },
          { label: t.stats.cases, value: stat(x?.cases_open) },
          { label: t.stats.appeals, value: stat(x?.appeals_pending) },
          { label: t.stats.flags, value: stat(x?.active_flags) },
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
        <ShieldQuestion className="h-4 w-4" aria-hidden="true" /> {t.human}
      </p>
    </>
  );
}
