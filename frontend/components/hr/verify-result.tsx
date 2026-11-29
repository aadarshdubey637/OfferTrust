"use client";

import { Pill } from "@/components/ui/misc";
import type { VerifyResponse } from "@/lib/api/types";
import { formatMoney, titleCase } from "@/lib/format";
import { OrgBadge } from "@/components/shared/status";

/** Renders a claim-verification response: allowed claims, denied claims and consent state. */
export function Result({ r }: { r: VerifyResponse }) {
  const c = r.claims as Record<string, Record<string, unknown>>;
  const row = (k: string, v: React.ReactNode) => (
    <div key={k} className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-0">
      <dt className="text-slate">{k}</dt>
      <dd className="text-right font-medium text-navy">{v}</dd>
    </div>
  );
  const comp = c.COMPENSATION?.compensation as Record<string, number | string | null> | null | undefined;
  return (
    <dl>
      {c.CREDENTIAL_VALIDITY &&
        row(
          "Credential",
          <Pill tone={c.CREDENTIAL_VALIDITY.valid ? "ok" : "bad"}>
            {c.CREDENTIAL_VALIDITY.valid
              ? "Valid"
              : `Not valid (${String(c.CREDENTIAL_VALIDITY.status).toLowerCase()})`}
          </Pill>,
        )}
      {c.CREDENTIAL_VALIDITY && row("Signature", c.CREDENTIAL_VALIDITY.signature_valid ? "Verified" : "Invalid")}
      {c.ISSUER &&
        row(
          "Issuer",
          <>
            {String(c.ISSUER.name)} <OrgBadge status={String(c.ISSUER.verification_state)} />
          </>,
        )}
      {c.OFFER_STATUS && row("Offer", titleCase(String(c.OFFER_STATUS.offer_validity)))}
      {c.DOCUMENT_INTEGRITY && row("Integrity", titleCase(String(c.DOCUMENT_INTEGRITY.integrity_state)))}
      {c.REVOCATION &&
        row(
          "Revoked / expired",
          `${c.REVOCATION.revoked ? "Revoked" : "Not revoked"} · ${c.REVOCATION.expired ? "Expired" : "Not expired"}`,
        )}
      {c.COMPENSATION_DISCLOSURE_AUTHORIZED &&
        row(
          "Compensation access",
          c.COMPENSATION_DISCLOSURE_AUTHORIZED.authorized ? "Authorized by candidate" : "Not granted",
        )}
      {c.ROLE && row("Job title", String(c.ROLE.job_title ?? "—"))}
      {c.COMPANY_DETAILS && row("Company", String(c.COMPANY_DETAILS.company ?? "—"))}
      {c.DATES &&
        row("Dates", `Issued ${String(c.DATES.issue_date ?? "—")} · Joining ${String(c.DATES.joining_date ?? "—")}`)}
      {c.LIFECYCLE_STATUS &&
        row(
          "Status",
          `${titleCase(String(c.LIFECYCLE_STATUS.lifecycle_status))} · ${titleCase(String(c.LIFECYCLE_STATUS.verification_status))}`,
        )}
      {c.CANDIDATE_MATCH &&
        row("Candidate match", c.CANDIDATE_MATCH.candidate_match_confirmed ? "Confirmed" : "Not confirmed")}
      {comp && row("Annual CTC", formatMoney(comp.annual_ctc as number, comp.currency as string))}
      {comp &&
        row(
          "Fixed / Variable",
          `${formatMoney(comp.fixed_compensation as number, comp.currency as string)} / ${formatMoney(comp.variable_compensation as number, comp.currency as string)}`,
        )}
    </dl>
  );
}
