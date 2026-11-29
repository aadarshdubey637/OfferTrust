"use client";

import { HeroBanner } from "@/components/shared/hero-banner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  KeyRound,
  Plus,
  ShieldCheck,
  Upload,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CandidateInsights } from "@/components/candidate/insights";
import { ApproveConsentDialog, ConsentRow, CountUp, OfferDrawer, useRevoke } from "@/components/shared/interactive";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/page";
import { LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { ConfirmDialog } from "@/components/shared/widgets";
import { LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { Analytics, Consents } from "@/lib/api/endpoints";
import type { Consent, Offer } from "@/lib/api/types";
import { formatDate, greeting } from "@/lib/format";
import { useAction, useConsents, useMe, useOffers, useProfile } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

const CountBarChart = dynamic(() => import("@/components/charts").then((m) => m.CountBarChart), {
  ssr: false,
  loading: () => <Skeleton className="h-56" />,
});

const CHIPS = [
  ["All", ""],
  ["Verified", "VERIFIED"],
  ["Needs review", "NEEDS_REVIEW"],
  ["Offered", "OFFERED"],
] as const;

function StatLink({
  href,
  label,
  value,
  icon,
  tone,
  loading,
}: {
  href: string;
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: string;
  loading: boolean;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-card border border-line bg-white p-5 hover:border-[#c9d2de]"
      aria-label={`${label}: ${value}. Open`}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate">{label}</p>
        <span className={cn("grid h-9 w-9 place-items-center rounded-lg", tone)} aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-16" />
      ) : (
        <p className="tabular mt-2 text-[32px] font-semibold leading-none text-ink">
          <CountUp value={value} />
        </p>
      )}
      <p className="mt-2 flex items-center gap-1 text-xs text-slate group-hover:text-ink">
        View <ChevronRight className="h-3 w-3" />
      </p>
    </Link>
  );
}

export default function CandidateDashboard() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const offers = useOffers({ limit: 100, sort: "-created_at" });
  const consents = useConsents({ limit: 100 });
  const [chip, setChip] = useState("");
  const [drawer, setDrawer] = useState<Offer | null>(null);
  const [approving, setApproving] = useState<Consent | null>(null);
  const [denying, setDenying] = useState<Consent | null>(null);
  const [revoking, setRevoking] = useState<Consent | null>(null);
  const [now] = useState(() => Date.now());
  const items = useMemo(() => offers.data?.items ?? [], [offers.data]);
  const cons = consents.data?.items ?? [];
  const active = cons.filter((c) => c.status === "ACTIVE");
  const requested = cons.filter((c) => c.status === "REQUESTED");
  const verified = items.filter((o) => o.verification_status === "VERIFIED").length;
  const pending = items.filter((o) => !["VERIFIED", "REJECTED", "DISPUTED"].includes(o.verification_status)).length;
  const needsReview = items.filter((o) => ["NEEDS_REVIEW", "EVIDENCE_REVIEW"].includes(o.verification_status));
  const expiringGrants = active.filter((c) => c.expires_at && new Date(c.expires_at).getTime() - now < 3 * 86400_000);
  const nearExpiry = items.filter(
    (o) =>
      o.expiry_date &&
      ["OFFERED", "AMENDED"].includes(o.current_offer_status) &&
      new Date(o.expiry_date).getTime() - now < 7 * 86400_000 &&
      new Date(o.expiry_date).getTime() > now,
  );
  const shown = chip
    ? items.filter((o) => (chip === "OFFERED" ? o.current_offer_status === "OFFERED" : o.verification_status === chip))
    : items;
  const withComp = items.filter((o) => o.compensation?.annual_ctc);
  const cmp = useQuery({
    queryKey: ["comparison", "dash"],
    queryFn: () => Analytics.comparison(),
    enabled: withComp.length >= 2,
  });
  const chart = (cmp.data?.offers ?? [])
    .filter((o) => o.annual_ctc)
    .map((o) => ({ name: o.job_title.slice(0, 16), value: o.annual_ctc as number }));
  const name = profile?.full_name?.split(" ")[0] ?? me?.email.split("@")[0] ?? "";

  const reject = useAction((id: string) => Consents.reject(id), {
    success: "Request denied",
    onSuccess: () => {
      setDenying(null);
      qc.invalidateQueries({ queryKey: ["consents"] });
    },
  });
  const revoke = useRevoke();
  const toConsent = () => document.getElementById("consent-section")?.scrollIntoView({ behavior: "smooth" });

  const attention: { key: string; icon: React.ReactNode; text: string; cta: string; onClick: () => void }[] = [];
  if (requested.length)
    attention.push({
      key: "req",
      icon: <KeyRound className="h-4 w-4" />,
      text: `${requested.length} recruiter ${requested.length === 1 ? "request needs" : "requests need"} your decision`,
      cta: "Review requests",
      onClick: toConsent,
    });
  if (needsReview.length)
    attention.push({
      key: "rev",
      icon: <AlertTriangle className="h-4 w-4" />,
      text: `${needsReview.length} offer${needsReview.length === 1 ? "" : "s"} need${needsReview.length === 1 ? "s" : ""} review`,
      cta: "See why",
      onClick: () => setDrawer(needsReview[0]),
    });
  if (expiringGrants.length)
    attention.push({
      key: "exp",
      icon: <Clock className="h-4 w-4" />,
      text: `${expiringGrants.length} access grant${expiringGrants.length === 1 ? "" : "s"} expire within 3 days`,
      cta: "Manage access",
      onClick: toConsent,
    });
  if (nearExpiry.length)
    attention.push({
      key: "near",
      icon: <Clock className="h-4 w-4" />,
      text: `${nearExpiry[0].job_title} is valid until ${formatDate(nearExpiry[0].expiry_date)}`,
      cta: "Open offer",
      onClick: () => router.push(`/candidate/offers/${nearExpiry[0].id}`),
    });

  return (
    <>
      <HeroBanner
        title={`${greeting()}, ${name}`}
        subtitle="Your offers, verification status and sharing permissions in one place."
        actions={
          <Link href="/candidate/upload" className={LinkButtonClass("primary")}>
            <Upload className="h-4 w-4" /> Upload offer letter
          </Link>
        }
      />

      <Card className="mb-6">
        <CardHeader title="What needs your attention" />
        {offers.isLoading || consents.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-12" />
          </div>
        ) : attention.length === 0 ? (
          <CardBody className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-ok" aria-hidden="true" />
            <p className="text-sm text-ink">You&apos;re all caught up. Nothing needs your action right now.</p>
          </CardBody>
        ) : (
          <ul className="divide-y divide-line">
            {attention.map((a) => (
              <li key={a.key}>
                <button
                  onClick={a.onClick}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[#f8fafc]"
                >
                  <span className="flex items-center gap-3 text-sm text-ink">
                    <span
                      className="grid h-8 w-8 place-items-center rounded-lg bg-warn-soft text-warn-ink"
                      aria-hidden="true"
                    >
                      {a.icon}
                    </span>
                    {a.text}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand">
                    {a.cta}
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatLink
          href="/candidate/offers"
          label="Total offers"
          value={offers.data?.total ?? 0}
          loading={offers.isLoading}
          icon={<FileText className="h-5 w-5" />}
          tone="bg-info-soft text-info"
        />
        <StatLink
          href="/candidate/offers?verification=VERIFIED"
          label="Verified offers"
          value={verified}
          loading={offers.isLoading}
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="bg-ok-soft text-ok"
        />
        <StatLink
          href="/candidate/offers?verification=PENDING"
          label="Pending verification"
          value={pending}
          loading={offers.isLoading}
          icon={<Clock className="h-5 w-5" />}
          tone="bg-warn-soft text-warn-ink"
        />
        <StatLink
          href="/candidate/consent"
          label="Active access grants"
          value={active.length}
          loading={consents.isLoading}
          icon={<KeyRound className="h-5 w-5" />}
          tone="bg-info-soft text-info"
        />
      </div>

      {items.length > 0 && <CandidateInsights offers={items} />}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            title="My offers"
            description="Select an offer for a quick view"
            action={
              <Link href="/candidate/offers" className="text-sm font-semibold text-brand">
                View all
              </Link>
            }
          />
          <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3" role="group" aria-label="Filter offers">
            {CHIPS.map(([l, v]) => (
              <button
                key={l}
                onClick={() => setChip(v)}
                aria-pressed={chip === v}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold",
                  chip === v ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-muted",
                )}
              >
                {l}
              </button>
            ))}
          </div>
          {offers.isLoading ? (
            <TableSkeleton rows={4} />
          ) : offers.error ? (
            <ErrorState error={offers.error} onRetry={() => offers.refetch()} compact />
          ) : items.length === 0 ? (
            <EmptyState
              title="No offers have been uploaded yet"
              message="Upload an offer letter to start verification."
              action={
                <Link href="/candidate/upload" className={LinkButtonClass("primary", "sm")}>
                  <Plus className="h-4 w-4" /> Upload offer letter
                </Link>
              }
            />
          ) : shown.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate">No offers match this filter.</p>
          ) : (
            <ul className="divide-y divide-line">
              {shown.slice(0, 8).map((o) => (
                <li key={o.id}>
                  <button
                    onClick={() => setDrawer(o)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[#f8fafc]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{o.job_title}</span>
                      <span className="text-sm text-slate">
                        {o.organization_name ?? o.claimed_company_name ?? "Company not linked"} ·{" "}
                        {formatDate(o.issue_date ?? o.created_at)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <LifecycleBadge status={o.current_offer_status} />
                      <VerificationBadge status={o.verification_status} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {chart.length >= 2 && (
            <Card>
              <CardHeader
                title="Compare your offers"
                description="Annual CTC"
                action={
                  <Link href="/candidate/compare" className="text-sm font-semibold text-brand">
                    Compare and benchmarks
                  </Link>
                }
              />
              <CardBody>
                <CountBarChart data={chart} label="Annual CTC per offer" />
              </CardBody>
            </Card>
          )}
          <Card id="consent-section">
            <CardHeader
              title="Who can see your data"
              description="Requests and active access"
              action={
                <Link href="/candidate/consent" className="text-sm font-semibold text-brand">
                  Manage
                </Link>
              }
            />
            {consents.isLoading ? (
              <div className="p-5">
                <Skeleton className="h-20" />
              </div>
            ) : [...requested, ...active].length === 0 ? (
              <p className="p-5 text-sm text-slate">No one has asked to see your offers. You stay in control.</p>
            ) : (
              <ul className="divide-y divide-line">
                {[...requested, ...active].slice(0, 4).map((c) => (
                  <ConsentRow key={c.id} c={c} onApprove={setApproving} onReject={setDenying} onRevoke={setRevoking} />
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <OfferDrawer offer={drawer} onClose={() => setDrawer(null)} base="/candidate" />
      <ApproveConsentDialog consent={approving} onClose={() => setApproving(null)} />
      <ConfirmDialog
        open={!!denying}
        onClose={() => setDenying(null)}
        danger
        title="Deny this request?"
        description="The recruiter is told the request was declined. They can send a new one."
        confirmLabel="Deny request"
        loading={reject.isPending}
        onConfirm={() => denying && reject.mutate(denying.id)}
      />
      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        danger
        title="Revoke access?"
        description="The recruiter loses access immediately."
        confirmLabel="Revoke access"
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id, { onSuccess: () => setRevoking(null) })}
      />
    </>
  );
}
