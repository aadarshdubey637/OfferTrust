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

const quiet = <p className="text-sm text-slate">Upload an offer letter to see its progress here.</p>;

/** Lifecycle stepper (Offered, Accepted, Joined) for the most recent offer. */
export function OfferStatusCard({ offer, loading }: { offer?: Offer; loading: boolean }) {
  return (
    <SectionCard
      eyebrow="Offer status"
      title={offer ? companyOf(offer) : "Latest offer"}
      description={offer?.job_title}
      loading={loading}
      skeleton={<Skeleton className="mx-6 mb-6 h-24" />}
      empty={offer ? undefined : quiet}
    >
      {offer && <Stepper model={stepperFor(offer.current_offer_status)} label={`Progress of ${offer.job_title}`} />}
    </SectionCard>
  );
}

/** The key verification checks of the most recent offer, from the real verification endpoint. */
export function ChecksCard({ offer, loading }: { offer?: Offer; loading: boolean }) {
  const ver = useVerification(offer?.id ?? "");
  const items = keyChecks(ver.data?.checks ?? []).map((c) => ({
    key: c.check_type,
    label: CHECK_LABEL[c.check_type] ?? titleCase(c.check_type),
    outcome: checkOutcome(c),
  }));
  let empty: React.ReactNode;
  if (!offer) empty = quiet;
  else if (items.length === 0) empty = <p className="text-sm text-slate">No checks have run yet.</p>;
  return (
    <SectionCard
      eyebrow="Verification checks"
      title="What we checked"
      loading={loading || (!!offer && ver.isLoading)}
      skeleton={<Skeleton className="mx-6 mb-6 h-36" />}
      error={ver.error}
      onRetry={() => ver.refetch()}
      empty={empty}
      action={
        offer && (
          <Link href={`/candidate/offers/${offer.id}`} className="text-sm font-semibold text-brand">
            Details
          </Link>
        )
      }
    >
      <CheckList items={items} />
    </SectionCard>
  );
}
