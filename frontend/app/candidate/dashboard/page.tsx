"use client";

import { HeroBanner } from "@/components/shared/hero-banner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, KeyRound, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { type AttentionItem, AttentionCard } from "@/components/candidate/dashboard/attention-card";
import { CompareCard } from "@/components/candidate/dashboard/compare-card";
import { ConsentCard } from "@/components/candidate/dashboard/consent-card";
import { OffersCard } from "@/components/candidate/dashboard/offers-card";
import { DashboardStats } from "@/components/candidate/dashboard/stats";
import { CandidateInsights } from "@/components/candidate/insights";
import { ApproveConsentDialog, OfferDrawer, useRevoke } from "@/components/shared/interactive";
import { ConfirmDialog } from "@/components/shared/widgets";
import { LinkButtonClass } from "@/components/ui/button";
import { Analytics, Consents } from "@/lib/api/endpoints";
import type { Consent, Offer } from "@/lib/api/types";
import { formatDate, greeting } from "@/lib/format";
import { useAction, useConsents, useMe, useOffers, useProfile } from "@/lib/hooks/queries";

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

  const attention: AttentionItem[] = [];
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

      <AttentionCard loading={offers.isLoading || consents.isLoading} items={attention} />

      <DashboardStats
        total={offers.data?.total ?? 0}
        verified={verified}
        pending={pending}
        activeGrants={active.length}
        offersLoading={offers.isLoading}
        consentsLoading={consents.isLoading}
      />

      {items.length > 0 && <CandidateInsights offers={items} />}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <OffersCard
          chip={chip}
          onChipChange={setChip}
          loading={offers.isLoading}
          error={offers.error}
          onRetry={() => offers.refetch()}
          items={items}
          shown={shown}
          onSelect={setDrawer}
        />

        <div className="space-y-6">
          {chart.length >= 2 && <CompareCard data={chart} />}
          <ConsentCard
            loading={consents.isLoading}
            consents={[...requested, ...active]}
            onApprove={setApproving}
            onReject={setDenying}
            onRevoke={setRevoking}
          />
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
