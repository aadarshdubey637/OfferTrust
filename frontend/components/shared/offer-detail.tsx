"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Flag, Info, Printer, ShieldCheck, Ticket } from "lucide-react";
import { useState } from "react";
import { ErrorState, PageHeader } from "@/components/shared/page";
import { LifecycleBadge, VerificationBadge, verificationHint } from "@/components/shared/status";
import { CompensationBreakdown, ConfirmDialog } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/form";
import { Mono, Skeleton } from "@/components/ui/misc";
import { Offers } from "@/lib/api/endpoints";
import { formatDate } from "@/lib/format";
import {
  useAction,
  useCredentials,
  useOffer,
  useOfferDocuments,
  useTimeline,
  useVerification,
} from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { ConfirmSheet, AmendSheet } from "./offer-sheets";
import { DocumentsTab, TimelineTab, VerificationTab } from "./offer-tabs";

const TABS = ["Overview", "Verification", "Timeline", "Documents"] as const;

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate">{label}</dt>
      <dd className="mt-0.5 text-sm text-navy">{value || "—"}</dd>
    </div>
  );
}

export function OfferDetailView({ offerId, mode }: { offerId: string; mode: "candidate" | "company" }) {
  const qc = useQueryClient();
  const offer = useOffer(offerId);
  const ver = useVerification(offerId);
  const tl = useTimeline(offerId);
  const docs = useOfferDocuments(offerId);
  const creds = useCredentials({ limit: 100 });
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [dlg, setDlg] = useState<null | "withdraw" | "decline" | "confirm" | "amend" | "joined">(null);
  const [reason, setReason] = useState("");

  const refresh = () =>
    ["offer", "offers", "verification", "timeline", "credentials", "documents"].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    );
  const act = useAction(
    (v: { a: "withdraw" | "accept" | "decline" | "joined"; reason?: string }) => Offers.action(offerId, v.a, v.reason),
    {
      success: "Offer updated",
      onSuccess: () => {
        setDlg(null);
        setReason("");
        refresh();
      },
    },
  );
  const issue = useAction(() => Offers.issueCredential(offerId), {
    success: "Verification credential issued",
    onSuccess: refresh,
  });

  if (offer.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64" />
      </div>
    );
  if (offer.error || !offer.data)
    return (
      <Card>
        <ErrorState error={offer.error} onRetry={() => offer.refetch()} />
      </Card>
    );
  const o = offer.data;
  const base = mode === "candidate" ? "/candidate" : "/company";
  const credential = creds.data?.items.find((c) => c.offer_id === o.id && c.credential_status === "ACTIVE");
  const terminal = ["DECLINED", "WITHDRAWN", "EXPIRED", "JOINED"].includes(o.current_offer_status);
  const isCandidate = o.viewer_relationship === "CANDIDATE";
  const issuerSide = o.viewer_relationship === "ISSUER_ORG";
  const issuedByIssuer = o.source === "ISSUER_ISSUED";

  /** Open the browser print dialog on the Verification tab (also "Save as PDF"); chrome is hidden by print styles. */
  const printReport = () => {
    setTab("Verification");
    window.setTimeout(() => window.print(), 300);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Offers", href: `${base}/offers` }, { label: o.offertrust_id }]}
        title={<>{o.job_title}</>}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{o.organization_name ?? o.claimed_company_name ?? "Company not linked"}</span>
            <span aria-hidden="true">·</span>
            <Mono>{o.offertrust_id}</Mono>
            <span aria-hidden="true">·</span>
            <span>Version {o.version}</span>
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={printReport}>
              <Printer className="h-4 w-4" /> Print report
            </Button>
            {isCandidate && (
              <Link href={`/candidate/reports?offer=${o.offertrust_id}`} className={LinkButtonClass("outline", "sm")}>
                <Flag className="h-4 w-4" /> Report an issue
              </Link>
            )}
            {isCandidate && (
              <Link href="/candidate/consent" className={LinkButtonClass("outline", "sm")}>
                Manage consent
              </Link>
            )}
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <LifecycleBadge status={o.current_offer_status} />
        <VerificationBadge status={o.verification_status} />
        <span className="text-[13px] text-slate">{verificationHint(o.verification_status)}</span>
      </div>

      <div
        role="tablist"
        aria-label="Offer sections"
        className="mb-5 flex print:hidden gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
              tab === t ? "border-brand text-brand" : "border-transparent text-slate hover:text-navy",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Offer details" />
              <CardBody>
                <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  <Detail label="Company" value={o.organization_name ?? o.claimed_company_name} />
                  <Detail label="Role" value={o.job_title} />
                  <Detail label="Department" value={o.department} />
                  <Detail label="Location" value={o.location} />
                  <Detail label="Employment type" value={o.employment_type} />
                  <Detail label="Reference" value={o.offer_reference && <Mono>{o.offer_reference}</Mono>} />
                  <Detail label="Issue date" value={formatDate(o.issue_date)} />
                  <Detail label="Joining date" value={formatDate(o.joining_date)} />
                  <Detail label="Offer expires" value={formatDate(o.expiry_date)} />
                  <Detail
                    label="Source"
                    value={issuedByIssuer ? "Issued by the organization" : "Submitted by the candidate"}
                  />
                </dl>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Compensation" description="Shown only to the candidate and the issuing organization" />
              <CardBody>
                <CompensationBreakdown comp={o.compensation} currency={o.currency} />
              </CardBody>
            </Card>
          </div>
          <div className="space-y-6">
            <Card>
              <CardHeader title="Actions" />
              <CardBody className="space-y-2">
                {terminal && (
                  <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-[13px] text-slate">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" /> This offer is {o.current_offer_status.toLowerCase()}.
                    History is preserved.
                  </p>
                )}
                {isCandidate && !terminal && ["OFFERED", "AMENDED"].includes(o.current_offer_status) && (
                  <>
                    <Button
                      className="w-full"
                      variant="success"
                      loading={act.isPending}
                      onClick={() => act.mutate({ a: "accept" })}
                    >
                      Accept offer
                    </Button>
                    <Button className="w-full" variant="outline" onClick={() => setDlg("decline")}>
                      Decline offer
                    </Button>
                  </>
                )}
                {(isCandidate || issuerSide) && o.current_offer_status === "ACCEPTED" && (
                  <Button className="w-full" variant="outline" onClick={() => setDlg("joined")}>
                    Mark as joined
                  </Button>
                )}
                {issuerSide &&
                  !isCandidate &&
                  !issuedByIssuer &&
                  !terminal &&
                  [
                    "ISSUER_CONFIRMATION_PENDING",
                    "NEEDS_REVIEW",
                    "UNCONFIRMED",
                    "PENDING",
                    "PARTIALLY_VERIFIED",
                  ].includes(o.verification_status) && (
                    <Button className="w-full" onClick={() => setDlg("confirm")}>
                      Confirm or deny this offer
                    </Button>
                  )}
                {issuerSide && issuedByIssuer && !terminal && (
                  <Button className="w-full" variant="outline" onClick={() => setDlg("amend")}>
                    Amend offer
                  </Button>
                )}
                {issuerSide && issuedByIssuer && !terminal && (
                  <Button className="w-full" variant="danger" onClick={() => setDlg("withdraw")}>
                    Withdraw offer
                  </Button>
                )}
                {isCandidate &&
                  !issuedByIssuer &&
                  !terminal &&
                  !["VERIFIED", "REJECTED", "DISPUTED"].includes(o.verification_status) && (
                    <Link href="/candidate/upload" className={LinkButtonClass("outline", "md", "w-full")}>
                      Upload another document
                    </Link>
                  )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Verification passport" />
              <CardBody>
                {credential ? (
                  <>
                    <p className="flex items-center gap-2 text-sm font-medium text-navy">
                      <ShieldCheck className="h-4 w-4 text-ok" /> Credential active
                    </p>
                    <p className="mt-1">
                      <Mono>{credential.credential_id}</Mono>
                    </p>
                    <Link href={`${base}/credentials`} className={LinkButtonClass("soft", "sm", "mt-3")}>
                      View passport
                    </Link>
                  </>
                ) : ver.data?.credential_eligible ? (
                  <>
                    <p className="text-sm text-slate">This offer is verified and eligible for a signed credential.</p>
                    <Button className="mt-3 w-full" loading={issue.isPending} onClick={() => issue.mutate(undefined)}>
                      <Ticket className="h-4 w-4" /> Generate credential
                    </Button>
                  </>
                ) : (
                  <div className="text-sm text-slate">
                    <p>A credential can be created once the offer is verified.</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
                      {ver.data?.credential_ineligibility_reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {tab === "Verification" && <VerificationTab ver={ver} />}

      {tab === "Timeline" && <TimelineTab tl={tl} />}

      {tab === "Documents" && <DocumentsTab docs={docs} offer={o} isCandidate={isCandidate} issuerSide={issuerSide} />}

      <ConfirmDialog
        open={dlg === "withdraw" || dlg === "decline" || dlg === "joined"}
        onClose={() => setDlg(null)}
        danger={dlg !== "joined"}
        title={
          dlg === "withdraw" ? "Withdraw this offer?" : dlg === "decline" ? "Decline this offer?" : "Mark as joined?"
        }
        description={
          dlg === "withdraw"
            ? "Active credentials will be revoked. The offer and its history are kept."
            : dlg === "decline"
              ? "This can't be undone. The offer and its history are kept."
              : "Records that the candidate has joined."
        }
        confirmLabel={dlg === "withdraw" ? "Withdraw offer" : dlg === "decline" ? "Decline offer" : "Confirm"}
        loading={act.isPending}
        onConfirm={() => act.mutate({ a: dlg as "withdraw" | "decline" | "joined", reason: reason || undefined })}
      >
        <Field label="Reason (optional)">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </Field>
      </ConfirmDialog>
      <ConfirmSheet
        open={dlg === "confirm"}
        onClose={() => setDlg(null)}
        offer={o}
        onDone={() => {
          setDlg(null);
          refresh();
        }}
      />
      <AmendSheet
        open={dlg === "amend"}
        onClose={() => setDlg(null)}
        offer={o}
        onDone={() => {
          setDlg(null);
          refresh();
        }}
      />
    </>
  );
}
