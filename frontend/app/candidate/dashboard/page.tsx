"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, GitCompare, KeyRound, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ActivityCard } from "@/components/candidate/dashboard/activity-card";
import { type AttentionItem, AttentionCard } from "@/components/candidate/dashboard/attention-card";
import { ConsentCard } from "@/components/candidate/dashboard/consent-card";
import { OffersCard } from "@/components/candidate/dashboard/offers-card";
import { PayCard } from "@/components/candidate/dashboard/pay-card";
import { ChecksCard, OfferStatusCard } from "@/components/candidate/dashboard/status-cards";
import { HeroPanel } from "@/components/shared/hero-banner";
import { ApproveConsentDialog, OfferDrawer, useRevoke } from "@/components/shared/interactive";
import { ConfirmDialog } from "@/components/shared/widgets";
import { LinkButtonClass } from "@/components/ui/button";
import { Consents } from "@/lib/api/endpoints";
import type { Consent, Offer } from "@/lib/api/types";
import { activeGrants, offerCounts } from "@/lib/candidate-dashboard";
import { formatDate } from "@/lib/format";
import { useAction, useConsents, useMe, useOffers, useProfile } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

export default function CandidateDashboard() {
  const router = useRouter();
  const qc = useQueryClient();
  const t = useAppT();
  const c = t.candidate;
  const a = c.attention;
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const offers = useOffers({ limit: 100, sort: "-created_at" });
  const consents = useConsents({ limit: 100 });
  const [drawer, setDrawer] = useState<Offer | null>(null);
  const [approving, setApproving] = useState<Consent | null>(null);
  const [denying, setDenying] = useState<Consent | null>(null);
  const [revoking, setRevoking] = useState<Consent | null>(null);
  const [now] = useState(() => Date.now());
  const items = useMemo(() => offers.data?.items ?? [], [offers.data]);
  const cons = consents.data?.items ?? [];
  const active = activeGrants(cons, now);
  const requested = cons.filter((c) => c.status === "REQUESTED");
  const counts = offerCounts(items);
  const needsReview = items.filter((o) => ["NEEDS_REVIEW", "EVIDENCE_REVIEW"].includes(o.verification_status));
  const expiringGrants = active.filter((c) => c.expires_at && new Date(c.expires_at).getTime() - now < 3 * 86400_000);
  const nearExpiry = items.filter(
    (o) =>
      o.expiry_date &&
      ["OFFERED", "AMENDED"].includes(o.current_offer_status) &&
      new Date(o.expiry_date).getTime() - now < 7 * 86400_000 &&
      new Date(o.expiry_date).getTime() > now,
  );
  const name = profile?.full_name?.split(" ")[0] ?? me?.email.split("@")[0] ?? "";
  const latest = items[0];
  const offersLoading = offers.isLoading;

  const reject = useAction((id: string) => Consents.reject(id), {
    success: "Request denied", // i18n boundary: mutation toasts stay English
    onSuccess: () => {
      setDenying(null);
      qc.invalidateQueries({ queryKey: ["consents"] });
    },
  });
  const revoke = useRevoke();
  const toConsent = () => document.getElementById("consent-section")?.scrollIntoView({ behavior: "smooth" });

  const attention: AttentionItem[] = [];
  if (requested.length)
    attention.push({
      key: "req",
      icon: <KeyRound className="h-4 w-4" />,
      text: a.requests(requested.length),
      cta: a.reviewRequests,
      onClick: toConsent,
    });
  if (needsReview.length)
    attention.push({
      key: "rev",
      icon: <AlertTriangle className="h-4 w-4" />,
      text: a.review(needsReview.length),
      cta: a.seeWhy,
      onClick: () => setDrawer(needsReview[0]),
    });
  if (expiringGrants.length)
    attention.push({
      key: "exp",
      icon: <Clock className="h-4 w-4" />,
      text: a.grants(expiringGrants.length),
      cta: a.manageAccess,
      onClick: toConsent,
    });
  if (nearExpiry.length)
    attention.push({
      key: "near",
      icon: <Clock className="h-4 w-4" />,
      text: a.validUntil(nearExpiry[0].job_title, formatDate(nearExpiry[0].expiry_date)),
      cta: a.openOffer,
      onClick: () => router.push(`/candidate/offers/${nearExpiry[0].id}`),
    });

  const stat = (v: number) => (offersLoading ? null : v);
  return (
    <>
      <HeroPanel
        eyebrow={c.eyebrow}
        title={t.greeting(new Date().getHours(), name)}
        subtitle={offersLoading ? c.loading : c.hero(items.length, counts.pending)}
        actions={
          <>
            <Link href="/candidate/upload" className={LinkButtonClass("cream")}>
              <Upload className="h-4 w-4" aria-hidden="true" /> {c.upload}
            </Link>
            <Link href="/candidate/compare" className={LinkButtonClass("onDark")}>
              <GitCompare className="h-4 w-4" aria-hidden="true" /> {c.compare}
            </Link>
          </>
        }
        statsLabel={c.statsLabel}
        stats={[
          { label: c.stats.verified, value: stat(counts.verified) },
          { label: c.stats.pending, value: stat(counts.pending), highlight: true },
          { label: c.stats.rejected, value: stat(counts.rejected) },
          { label: c.stats.expired, value: stat(counts.expired) },
        ]}
      />

      {attention.length > 0 && <AttentionCard loading={false} items={attention} />}

      <OffersCard
        loading={offersLoading}
        error={offers.error}
        onRetry={() => offers.refetch()}
        items={items}
        onSelect={setDrawer}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <PayCard offers={items} loading={offersLoading} />
        <div className="grid gap-6">
          <OfferStatusCard offer={latest} loading={offersLoading} />
          <ChecksCard offer={latest} loading={offersLoading} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ConsentCard
          loading={consents.isLoading}
          error={consents.error}
          onRetry={() => consents.refetch()}
          active={active}
          requested={requested}
          onApprove={setApproving}
          onReject={setDenying}
          onRevoke={setRevoking}
        />
        <ActivityCard />
      </div>

      <OfferDrawer offer={drawer} onClose={() => setDrawer(null)} base="/candidate" />
      <ApproveConsentDialog consent={approving} onClose={() => setApproving(null)} />
      <ConfirmDialog
        open={!!denying}
        onClose={() => setDenying(null)}
        danger
        title={c.deny.title}
        description={c.deny.text}
        confirmLabel={c.deny.confirm}
        loading={reject.isPending}
        onConfirm={() => denying && reject.mutate(denying.id)}
      />
      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        danger
        title={c.revoke.title}
        description={c.revoke.text}
        confirmLabel={c.revoke.confirm}
        loading={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id, { onSuccess: () => setRevoking(null) })}
      />
    </>
  );
}
