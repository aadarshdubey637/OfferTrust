"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ConfirmSheet } from "@/components/shared/offer-sheets";
import { LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Drawer } from "@/components/ui/dialog";
import { Mono } from "@/components/ui/misc";
import type { Offer } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { useAppT } from "@/lib/i18n/language-provider";

/** Fields a candidate submitted, shown so the issuer can compare them with their own records. */
function SubmittedFields({ offer }: { offer: Offer }) {
  const f = useAppT().company.review.fields;
  const rows: [string, React.ReactNode][] = [
    [f.candidate, offer.candidate_name],
    [f.jobTitle, offer.job_title],
    [f.reference, offer.offer_reference],
    [f.company, offer.claimed_company_name],
    [f.department, offer.department],
    [f.location, offer.location],
    [f.issued, formatDate(offer.issue_date)],
    [f.joining, formatDate(offer.joining_date)],
  ];
  return (
    <dl className="divide-y divide-line rounded-xl border border-line">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
          <dt className="text-slate">{k}</dt>
          <dd className="text-right font-medium text-ink">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Side drawer for reviewing a candidate-submitted offer without leaving the dashboard.
 * Compensation is never shown; the issuer's answer goes through the existing confirm dialog.
 */
export function IssuerReviewDrawer({ offer, onClose }: { offer: Offer | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [responding, setResponding] = useState(false);
  const t = useAppT().company.review;
  if (!offer) return null;
  const done = () => {
    setResponding(false);
    onClose();
    ["offers", "offer", "verification"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };
  return (
    <>
      <Drawer open={!responding} onClose={onClose} title={t.title} description={t.text}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Mono>{offer.offertrust_id}</Mono>
          <LifecycleBadge status={offer.current_offer_status} />
          <VerificationBadge status={offer.verification_status} />
        </div>
        <SubmittedFields offer={offer} />
        <p className="mt-4 rounded-xl bg-muted p-3 text-[13px] text-slate">{t.note}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={() => setResponding(true)}>{t.respond}</Button>
          <Link href={`/company/offers/${offer.id}`} className={LinkButtonClass("outline")}>
            {t.openFull}
          </Link>
        </div>
      </Drawer>
      <ConfirmSheet open={responding} onClose={() => setResponding(false)} offer={offer} onDone={done} />
    </>
  );
}
