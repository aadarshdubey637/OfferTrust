"use client";

import { Bell, GitCompare, KeyRound, ShieldCheck, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { StatusDonut } from "@/components/dashboard/lazy";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { SectionCard } from "@/components/dashboard/section-card";
import { VerificationBadge } from "@/components/shared/status";
import type { Offer } from "@/lib/api/types";
import { countBy, toChartRows } from "@/lib/dashboard";
import { timeAgo, titleCase } from "@/lib/format";
import { useNotifications, useVerification } from "@/lib/hooks/queries";

const ACTIONS = [
  { href: "/candidate/upload", label: "Upload an offer", icon: Upload },
  { href: "/candidate/credentials", label: "My credentials", icon: ShieldCheck },
  { href: "/candidate/consent", label: "Consent center", icon: KeyRound },
  { href: "/candidate/compare", label: "Compare offers", icon: GitCompare },
] as const;

/** Verification progress for the most recent offer: how many of its checks passed. */
function LatestProgress({ offer }: { offer: Offer }) {
  const ver = useVerification(offer.id);
  const checks = ver.data?.checks ?? [];
  const passed = checks.filter((c) => c.result === "PASS").length;
  return (
    <SectionCard
      title="Latest offer progress"
      description={offer.job_title}
      loading={ver.isLoading}
      error={ver.error}
      onRetry={() => ver.refetch()}
    >
      <div className="flex items-center gap-5">
        <ProgressRing value={passed} max={checks.length} label="Verification checks passed" />
        <div className="min-w-0 space-y-2">
          <VerificationBadge status={offer.verification_status} />
          <p className="text-[13px] text-slate">
            {passed} of {checks.length} checks passed.{" "}
            <Link href={`/candidate/offers/${offer.id}`} className="font-medium text-brand">
              See each check →
            </Link>
          </p>
        </div>
      </div>
    </SectionCard>
  );
}

/** Insight row for the candidate dashboard: progress ring, status donut, trust timeline and quick actions. */
export function CandidateInsights({ offers }: { offers: Offer[] }) {
  const notes = useNotifications({ limit: 6 });
  const lifecycle = useMemo(
    () =>
      toChartRows(
        countBy(offers, (o) => o.current_offer_status),
        titleCase,
      ),
    [offers],
  );
  const latest = offers[0];
  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ACTIONS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex items-center gap-3 rounded-card border border-line bg-white px-4 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-brand"
          >
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-soft text-brand" aria-hidden="true">
              <Icon className="h-4 w-4" />
            </span>
            {label}
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {latest && <LatestProgress offer={latest} />}
        {lifecycle.length > 0 && (
          <SectionCard title="Offers by status" description="Across everything you uploaded">
            <StatusDonut data={lifecycle} label="Offers by lifecycle status" />
          </SectionCard>
        )}
        <SectionCard
          title="Trust timeline"
          description="Recent activity on your account"
          padded={false}
          loading={notes.isLoading}
          error={notes.error}
          onRetry={() => notes.refetch()}
          empty={notes.data?.items.length === 0 ? <p className="text-sm text-slate">No activity yet.</p> : undefined}
        >
          <ol className="divide-y divide-line">
            {notes.data?.items.map((n) => (
              <li key={n.id} className="flex gap-3 px-5 py-3">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-slate" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{n.title}</p>
                  <p className="text-xs text-slate">{timeAgo(n.created_at)}</p>
                </div>
              </li>
            ))}
          </ol>
        </SectionCard>
      </div>
    </>
  );
}
