"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Flag, Info, ShieldCheck, Ticket } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState, PageHeader, TableSkeleton } from "@/components/shared/page";
import { CheckResultBadge, LifecycleBadge, VerificationBadge, verificationHint } from "@/components/shared/status";
import { CompensationBreakdown, ConfirmDialog, VerificationTimeline } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Mono, Skeleton } from "@/components/ui/misc";
import { Documents, Offers } from "@/lib/api/endpoints";
import type { Offer } from "@/lib/api/types";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import {
  useAction,
  useCredentials,
  useOffer,
  useOfferDocuments,
  useTimeline,
  useVerification,
} from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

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

      <div role="tablist" aria-label="Offer sections" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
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

      {tab === "Verification" && (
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
          )}
          {ver.data?.duplicate && (
            <div className="border-t border-line bg-[#FAFBFC] px-5 py-4 text-[13px] text-slate">
              <span className="font-medium text-navy">Duplicate intelligence:</span>{" "}
              {ver.data.duplicate.privacy_safe_message} Other people&apos;s identities are never disclosed.
            </div>
          )}
        </Card>
      )}

      {tab === "Timeline" && (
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
      )}

      {tab === "Documents" && (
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
                        {d.page_count} page(s) · {(d.file_size / 1024).toFixed(0)} KB · {titleCase(d.processing_status)}{" "}
                        · SHA-256 <Mono>{d.document_hash.slice(0, 12)}…</Mono>
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {isCandidate && ["AWAITING_CONFIRMATION", "NEEDS_REVIEW"].includes(d.processing_status) && (
                      <Link
                        href={`/candidate/upload?offer=${o.id}&doc=${d.id}`}
                        className={LinkButtonClass("soft", "sm")}
                      >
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
      )}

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

function ConfirmSheet({
  open,
  onClose,
  offer,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  offer: Offer;
  onDone: () => void;
}) {
  const [result, setResult] = useState<"CONFIRMED" | "DENIED" | "CANNOT_CONFIRM">("CONFIRMED");
  const [title, setTitle] = useState(offer.job_title);
  const [ref, setRef] = useState(offer.offer_reference ?? "");
  const [reason, setReason] = useState("");
  const m = useAction(
    () => {
      const fields: Record<string, string> = {};
      if (result === "CONFIRMED") {
        if (title) fields.job_title = title;
        if (ref) fields.offer_reference = ref;
      }
      return Offers.confirm(offer.id, {
        result,
        confirmed_fields: Object.keys(fields).length ? fields : undefined,
        reason: reason || undefined,
      });
    },
    { success: "Response recorded", onSuccess: onDone },
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Respond as issuer"
      description="State the fields YOU have on record. They are compared with what the candidate submitted. Compensation is never exposed by this action."
    >
      <div className="space-y-4">
        <Field label="Your response">
          <Select value={result} onChange={(e) => setResult(e.target.value as typeof result)}>
            <option value="CONFIRMED">We issued this offer</option>
            <option value="DENIED">We did NOT issue this offer</option>
            <option value="CANNOT_CONFIRM">We cannot confirm it</option>
          </Select>
        </Field>
        {result === "CONFIRMED" && (
          <>
            <Field label="Job title on your record" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Offer reference on your record">
              <Input value={ref} onChange={(e) => setRef(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Reason / note">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={result === "DENIED" ? "danger" : "primary"}
            loading={m.isPending}
            onClick={() => m.mutate(undefined)}
          >
            Submit response
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function AmendSheet({
  open,
  onClose,
  offer,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  offer: Offer;
  onDone: () => void;
}) {
  const [f, setF] = useState({
    job_title: offer.job_title,
    location: offer.location ?? "",
    joining_date: offer.joining_date ?? "",
    annual_ctc: offer.compensation?.annual_ctc?.toString() ?? "",
    reason: "",
  });
  const m = useAction(
    () => {
      const body: Record<string, unknown> = { reason: f.reason, job_title: f.job_title };
      if (f.location) body.location = f.location;
      if (f.joining_date) body.joining_date = f.joining_date;
      if (f.annual_ctc)
        body.compensation = {
          annual_ctc: Number(f.annual_ctc),
          currency: offer.compensation?.currency ?? offer.currency ?? "INR",
        };
      return Offers.amend(offer.id, body);
    },
    { success: "Offer amended — a new version was created", onSuccess: onDone },
  );
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Amend offer"
      description="Creates a new version. Existing credentials are superseded and the previous version stays in the history."
    >
      <div className="space-y-4">
        <Field label="Job title">
          <Input value={f.job_title} onChange={set("job_title")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location">
            <Input value={f.location} onChange={set("location")} />
          </Field>
          <Field label="Joining date">
            <Input type="date" value={f.joining_date} onChange={set("joining_date")} />
          </Field>
        </div>
        <Field label="Annual CTC">
          <Input type="number" min={0} value={f.annual_ctc} onChange={set("annual_ctc")} />
        </Field>
        <Field
          label="Reason for amendment"
          required
          error={f.reason.length > 0 && f.reason.length < 5 ? "At least 5 characters" : undefined}
        >
          <Textarea value={f.reason} onChange={set("reason")} maxLength={500} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={f.reason.length < 5} loading={m.isPending} onClick={() => m.mutate(undefined)}>
            Save amendment
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export { toast };
