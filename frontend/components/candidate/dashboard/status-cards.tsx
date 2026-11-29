"use client";

import Link from "next/link";
import { companyOf } from "@/components/candidate/dashboard/offers-card";
import { CheckList } from "@/components/dashboard/check-list";
import { SectionCard } from "@/components/dashboard/section-card";
import { Stepper } from "@/components/dashboard/stepper";
import { CHECK_LABEL } from "@/components/shared/interactive";
import { Skeleton } from "@/components/ui/misc";
import type { Offer } from "@/lib/api/types";
import { checkOutcome, keyChecks, stepperFor } from "@/lib/candidate-dashboard";
import { titleCase } from "@/lib/format";
import { useVerification } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

function Quiet() {
  return <p className="text-sm text-slate">{useAppT().candidate.progress.quiet}</p>;
}

/** Lifecycle stepper (Offered, Accepted, Joined) for the most recent offer. */
export function OfferStatusCard({ offer, loading }: { offer?: Offer; loading: boolean }) {
  const t = useAppT().candidate.progress;
  return (
    <SectionCard
      eyebrow={t.eyebrow}
      title={offer ? companyOf(offer) : t.latest}
      description={offer?.job_title}
      loading={loading}
      skeleton={<Skeleton className="mx-6 mb-6 h-24" />}
      empty={offer ? undefined : <Quiet />}
    >
      {offer && <Stepper model={stepperFor(offer.current_offer_status)} label={`Progress of ${offer.job_title}`} />}
    </SectionCard>
  );
}

/** The key verification checks of the most recent offer, from the real verification endpoint. */
export function ChecksCard({ offer, loading }: { offer?: Offer; loading: boolean }) {
  const t = useAppT().candidate.checks;
  const ver = useVerification(offer?.id ?? "");
  const items = keyChecks(ver.data?.checks ?? []).map((c) => ({
    key: c.check_type,
    label: CHECK_LABEL[c.check_type] ?? titleCase(c.check_type), // i18n boundary: check names stay English
    outcome: checkOutcome(c),
  }));
  let empty: React.ReactNode;
  if (!offer) empty = <Quiet />;
  else if (items.length === 0) empty = <p className="text-sm text-slate">{t.none}</p>;
  return (
    <SectionCard
      eyebrow={t.eyebrow}
      title={t.title}
      loading={loading || (!!offer && ver.isLoading)}
      skeleton={<Skeleton className="mx-6 mb-6 h-36" />}
      error={ver.error}
      onRetry={() => ver.refetch()}
      empty={empty}
      action={
        offer && (
          <Link href={`/candidate/offers/${offer.id}`} className="text-sm font-semibold text-brand">
            {t.details}
          </Link>
        )
      }
    >
      <CheckList items={items} />
    </SectionCard>
  );
}
