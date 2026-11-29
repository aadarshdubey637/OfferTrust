"use client";

import Link from "next/link";
import { Download, FileText } from "lucide-react";
import { ErrorState, TableSkeleton } from "@/components/shared/page";
import { CheckResultBadge } from "@/components/shared/status";
import { TrustSummary } from "@/components/shared/trust-summary";
import { VerificationTimeline } from "@/components/shared/widgets";
import { LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Mono, Skeleton } from "@/components/ui/misc";
import { Documents } from "@/lib/api/endpoints";
import { Offer } from "@/lib/api/types";
import { formatDateTime, titleCase } from "@/lib/format";
import { useOfferDocuments, useTimeline, useVerification } from "@/lib/hooks/queries";

const CHECK_LABEL: Record<string, string> = {
  ORGANIZATION_IDENTITY: "Issuer identity",
  ISSUER_CONFIRMATION: "Issuer confirmation",
  OFFER_REFERENCE: "Reference & field match",
  CANDIDATE_MATCH: "Candidate match",
  DOCUMENT_INTEGRITY: "Document integrity",
  DUPLICATE: "Duplicate check",
  INCONSISTENCY: "Consistency analysis",
  PROMPT_INJECTION: "Hostile-content screen",
  DOCUMENT_FORENSICS: "Document forensics",
  SENDER_IDENTITY: "Sender identity",
  LIFECYCLE: "Offer lifecycle",
  AI_ADVISORY: "AI observations (advisory)",
  ENTITY_FLAG: "Review flags",
};

/** Verification checks tab: every signal is shown separately; AI never decides. */
export function VerificationTab({ ver }: { ver: ReturnType<typeof useVerification> }) {
  return (
    <Card>
      <CardHeader
        title="Verification checks"
        description="Each signal is evaluated separately. AI never decides the outcome."
      />
      {ver.isLoading ? (
        <TableSkeleton rows={5} />
      ) : ver.error ? (
        <ErrorState error={ver.error} onRetry={() => ver.refetch()} compact />
      ) : (
        <>
          <TrustSummary checks={ver.data!.checks} />
          <ul className="divide-y divide-line">
            {ver.data!.checks.map((c) => (
              <li key={c.check_type} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-navy">
                    {CHECK_LABEL[c.check_type] ?? titleCase(c.check_type)}
                  </p>
                  <p className="mt-0.5 text-[13px] text-slate">{c.explanation}</p>
                  {c.check_type === "AI_ADVISORY" && Array.isArray(c.details?.notes) && (
                    <ul className="mt-1.5 list-disc pl-5 text-[13px] text-slate">
                      {(c.details!.notes as string[]).map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  )}
                  {Array.isArray(c.details?.signals) &&
                    (c.details!.signals as { code: string; message: string }[]).length > 0 && (
                      <ul className="mt-1.5 list-disc pl-5 text-[13px] text-slate">
                        {(c.details!.signals as { code: string; message: string }[]).map((s) => (
                          <li key={s.code}>{s.message}</li>
                        ))}
                      </ul>
                    )}
                  <p className="mt-1 text-[11px] text-slate">
                    Source: {titleCase(c.source)} · {formatDateTime(c.checked_at)}
                  </p>
                </div>
                <CheckResultBadge result={c.result} />
              </li>
            ))}
          </ul>
        </>
      )}
      {ver.data?.duplicate && (
        <div className="border-t border-line bg-surface-subtle px-5 py-4 text-[13px] text-slate">
          <span className="font-medium text-navy">Duplicate intelligence:</span>{" "}
          {ver.data.duplicate.privacy_safe_message} Other people&apos;s identities are never disclosed.
        </div>
      )}
    </Card>
  );
}

/** Append-only verification history tab. */
export function TimelineTab({ tl }: { tl: ReturnType<typeof useTimeline> }) {
  return (
    <Card>
      <CardHeader title="Verification history" description="Append-only. Earlier states are never erased." />
      <CardBody>
        {tl.isLoading ? (
          <Skeleton className="h-40" />
        ) : tl.error ? (
          <ErrorState error={tl.error} onRetry={() => tl.refetch()} compact />
        ) : (
          <VerificationTimeline items={tl.data!} />
        )}
      </CardBody>
    </Card>
  );
}

/** Documents tab: private files with authorized, audited downloads. */
export function DocumentsTab({
  docs,
  offer: o,
  isCandidate,
  issuerSide,
}: {
  docs: ReturnType<typeof useOfferDocuments>;
  offer: Offer;
  isCandidate: boolean;
  issuerSide: boolean;
}) {
  return (
    <Card>
      <CardHeader title="Documents" description="Stored privately. Downloads are authorized and audited." />
      {docs.isLoading ? (
        <TableSkeleton rows={2} />
      ) : (docs.data?.length ?? 0) === 0 ? (
        <div className="p-8 text-center text-sm text-slate">
          {isCandidate ? "No document uploaded for this offer yet." : "No document on file."}
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {docs.data!.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-soft text-brand">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-navy">{d.display_name}</p>
                  <p className="text-xs text-slate">
                    {d.page_count} page(s) · {(d.file_size / 1024).toFixed(0)} KB · {titleCase(d.processing_status)} ·
                    SHA-256 <Mono>{d.document_hash.slice(0, 12)}…</Mono>
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {isCandidate && ["AWAITING_CONFIRMATION", "NEEDS_REVIEW"].includes(d.processing_status) && (
                  <Link href={`/candidate/upload?offer=${o.id}&doc=${d.id}`} className={LinkButtonClass("soft", "sm")}>
                    Review fields
                  </Link>
                )}
                {(isCandidate || issuerSide) && (
                  <a href={Documents.downloadUrl(d.id)} className={LinkButtonClass("outline", "sm")}>
                    <Download className="h-4 w-4" /> Download
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
