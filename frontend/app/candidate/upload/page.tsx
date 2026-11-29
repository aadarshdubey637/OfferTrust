"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { FileUpload } from "@/components/shared/file-upload";
import { ErrorState, PageHeader } from "@/components/shared/page";
import { OrgBadge } from "@/components/shared/status";
import { Stepper } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Mono, Pill } from "@/components/ui/misc";
import { describeError } from "@/lib/api/client";
import { Documents, Offers, Orgs } from "@/lib/api/endpoints";
import type { ExtractedField } from "@/lib/api/types";
import { titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";

const STEPS = ["Upload", "Process", "Review", "Confirm"] as const;
const LABEL: Record<string, string> = {
  candidate_name: "Candidate",
  company_legal_name: "Company",
  company_display_name: "Company (display)",
  job_title: "Job title",
  location: "Location",
  offer_reference: "Offer reference",
  issue_date: "Issue date",
  joining_date: "Joining date",
  expiry_date: "Offer expiry",
  annual_ctc: "Annual CTC",
  fixed_pay: "Fixed pay",
  variable_pay: "Variable pay",
  bonus: "Bonus",
  benefits: "Benefits",
  currency: "Currency",
  hr_name: "HR contact",
  hr_contact: "HR email",
  signatory: "Signatory",
  offer_terms: "Terms",
};
type Action = "CONFIRM" | "CORRECT" | "REJECT";

function OrgPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDq(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, isFetching } = useQuery({
    queryKey: ["org-search", dq],
    queryFn: () => Orgs.list({ q: dq, limit: 6 }),
    enabled: dq.length >= 2,
  });
  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
          aria-hidden="true"
        />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search the issuing company by name"
          className="pl-9"
          aria-label="Search organizations"
        />
      </div>
      {isFetching && <p className="mt-2 text-xs text-slate">Searching…</p>}
      {data && data.items.length === 0 && (
        <p className="mt-2 text-xs text-slate">
          No registered organization matches. You can continue without linking one; issuer confirmation will stay
          unavailable.
        </p>
      )}
      <ul className="mt-2 space-y-1.5">
        {data?.items.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              onClick={() => onChange(value === o.id ? null : o.id)}
              aria-pressed={value === o.id}
              className={cn(
                "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm",
                value === o.id ? "border-brand bg-brand-soft" : "border-line bg-white hover:bg-muted",
              )}
            >
              <span>
                <span className="font-medium text-navy">{o.display_name}</span>
                <span className="ml-2 text-xs text-slate">{o.official_domain}</span>
              </span>
              <OrgBadge status={o.verification_status} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Wizard() {
  const qc = useQueryClient();
  const sp = useSearchParams();
  const [step, setStep] = useState(sp.get("doc") ? 2 : 0);
  const [file, setFile] = useState<File | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [offerId, setOfferId] = useState<string | null>(sp.get("offer"));
  const [docId, setDocId] = useState<string | null>(sp.get("doc"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [choice, setChoice] = useState<Record<string, { action: Action; value: string }>>({});
  const [all, setAll] = useState(true);

  // Real polling of the backend; no simulated progress.
  const doc = useQuery({
    queryKey: ["doc-status", docId],
    queryFn: () => Documents.status(docId!),
    enabled: !!docId && step === 1,
    refetchInterval: (q) =>
      q.state.data && !["STORED", "PROCESSING"].includes(q.state.data.processing_status) ? false : 1500,
  });
  useEffect(() => {
    const s = doc.data?.processing_status;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- advance when the backend reports processing finished
    if (step === 1 && s && !["STORED", "PROCESSING"].includes(s)) setStep(2);
  }, [doc.data, step]);

  const extraction = useQuery({
    queryKey: ["extraction", docId],
    queryFn: () => Documents.extraction(docId!),
    enabled: !!docId && step >= 2,
  });

  async function start() {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      let oid = offerId;
      if (!oid) {
        const o = await Offers.create({ organization_id: orgId ?? undefined });
        oid = o.id;
        setOfferId(oid);
      }
      const d = await Offers.upload(oid, file);
      setDocId(d.id);
      setStep(1);
    } catch (e) {
      setErr(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!docId) return;
    setBusy(true);
    setErr(null);
    try {
      const decisions = Object.entries(choice).map(([field_name, c]) => ({
        field_name,
        action: c.action,
        value: c.action === "CORRECT" ? c.value : undefined,
      }));
      await Documents.confirm(docId, { decisions, confirm_all_remaining: all });
      ["offer", "offers", "verification", "timeline", "extraction"].forEach((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      );
      setStep(3);
      toast.success("Fields confirmed — verification updated");
    } catch (e) {
      setErr(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  const fields = extraction.data?.fields ?? [];
  const uncertain = (f: ExtractedField) => f.validation_state !== "VALID" || f.confidence < 0.7;

  return (
    <>
      <PageHeader
        title="Upload an offer"
        subtitle="We extract the details, you confirm them, then verification begins."
      />
      <Stepper steps={STEPS} current={step} />
      {step === 0 && (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <FileUpload file={file} onFile={setFile} disabled={busy} />
            <Card>
              <CardHeader
                title="Issuing company (recommended)"
                description="Linking the company lets it confirm your offer. You can skip this and add it later."
              />
              <CardBody>
                <OrgPicker value={orgId} onChange={setOrgId} />
              </CardBody>
            </Card>
            {err && (
              <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm font-medium text-bad">
                {err}
              </p>
            )}
            <Button size="lg" disabled={!file} loading={busy} onClick={start}>
              Upload & process
            </Button>
          </div>
          <Card className="h-fit">
            <CardHeader title="What happens to your file" />
            <CardBody className="space-y-3 text-sm text-slate">
              <p>• Checked as a real PDF (type, size, pages, no active content).</p>
              <p>• Stored privately under a random name — never publicly accessible.</p>
              <p>• Fingerprinted to detect tampering and duplicates, without revealing anyone&apos;s identity.</p>
              <p>• Nothing is verified until the issuer confirms it.</p>
            </CardBody>
          </Card>
        </div>
      )}
      {step === 1 && (
        <Card>
          <CardBody className="py-14 text-center">
            {doc.data?.processing_status === "FAILED" ? (
              <>
                <AlertTriangle className="mx-auto h-9 w-9 text-bad" />
                <h2 className="mt-3 text-lg font-semibold text-navy">Processing failed</h2>
                <p className="mt-1 text-sm text-slate">
                  {doc.data.processing_error ?? "The document could not be processed."}
                </p>
                <Button
                  className="mt-4"
                  variant="outline"
                  onClick={() => {
                    setStep(0);
                    setFile(null);
                    setDocId(null);
                  }}
                >
                  Try another file
                </Button>
              </>
            ) : (
              <>
                <Loader2 className="mx-auto h-9 w-9 animate-spin text-brand" />
                <h2 className="mt-3 text-lg font-semibold text-navy">Processing your document</h2>
                <p className="mt-1 text-sm text-slate">
                  Status:{" "}
                  <span className="font-medium text-ink">{titleCase(doc.data?.processing_status ?? "STORED")}</span>.
                  Extracting text and fields…
                </p>
              </>
            )}
            {doc.error && <ErrorState error={doc.error} onRetry={() => doc.refetch()} compact />}
          </CardBody>
        </Card>
      )}
      {step === 2 && (
        <>
          {extraction.isLoading ? (
            <Card>
              <CardBody className="py-14 text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-brand" />
              </CardBody>
            </Card>
          ) : extraction.error ? (
            <Card>
              <ErrorState error={extraction.error} onRetry={() => extraction.refetch()} />
            </Card>
          ) : fields.length === 0 ? (
            <Card>
              <CardBody className="py-12 text-center">
                <AlertTriangle className="mx-auto h-8 w-8 text-warn" />
                <h2 className="mt-3 text-lg font-semibold text-navy">No readable text was found</h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate">
                  This looks like a scanned image and OCR is unavailable. The document has been sent for review, or you
                  can add details manually on the offer page.
                </p>
                <Link
                  href={offerId ? `/candidate/offers/${offerId}` : "/candidate/offers"}
                  className={LinkButtonClass("primary", "md", "mt-4")}
                >
                  Go to offer
                </Link>
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader
                title="Review extracted details"
                description="Original values are preserved. Corrections are stored separately. Highlighted fields are uncertain."
              />
              <ul className="divide-y divide-line">
                {fields.map((f) => {
                  const c = choice[f.field_name];
                  return (
                    <li
                      key={f.id}
                      className={cn(
                        "grid gap-3 px-5 py-4 md:grid-cols-[180px_1fr_auto] md:items-start",
                        uncertain(f) && "bg-warn-soft/40",
                      )}
                    >
                      <div>
                        <p className="text-sm font-medium text-navy">
                          {LABEL[f.field_name] ?? titleCase(f.field_name)}
                        </p>
                        <p className="text-xs text-slate">
                          {f.source_page ? `Page ${f.source_page} · ` : ""}
                          {Math.round(f.confidence * 100)}% · {titleCase(f.source)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="break-words text-sm text-ink">{f.value ?? "—"}</p>
                        {f.candidate_value && (
                          <p className="mt-1 text-xs text-ok">Your correction: {f.candidate_value}</p>
                        )}
                        {f.evidence_text && (
                          <p className="mt-1 line-clamp-2 text-xs italic text-slate">“{f.evidence_text}”</p>
                        )}
                        {uncertain(f) && (
                          <Pill tone="warn" className="mt-1.5">
                            Please check this field
                          </Pill>
                        )}
                        {c?.action === "CORRECT" && (
                          <Input
                            className="mt-2"
                            value={c.value}
                            onChange={(e) =>
                              setChoice({ ...choice, [f.field_name]: { action: "CORRECT", value: e.target.value } })
                            }
                            aria-label={`Correct value for ${LABEL[f.field_name] ?? f.field_name}`}
                            placeholder="Enter the correct value"
                          />
                        )}
                      </div>
                      <div
                        className="flex gap-1"
                        role="group"
                        aria-label={`Decision for ${LABEL[f.field_name] ?? f.field_name}`}
                      >
                        {(
                          [
                            ["CONFIRM", "Confirm"],
                            ["CORRECT", "Correct"],
                            ["REJECT", "Reject"],
                          ] as const
                        ).map(([a, l]) => (
                          <button
                            key={a}
                            type="button"
                            aria-pressed={c?.action === a}
                            onClick={() =>
                              setChoice({ ...choice, [f.field_name]: { action: a, value: c?.value ?? f.value ?? "" } })
                            }
                            className={cn(
                              "rounded-md border px-2.5 py-1 text-xs font-medium",
                              c?.action === a
                                ? a === "REJECT"
                                  ? "border-bad bg-bad-soft text-bad"
                                  : "border-brand bg-brand-soft text-brand"
                                : "border-line bg-white hover:bg-muted",
                            )}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-5">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={all}
                    onChange={(e) => setAll(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />{" "}
                  Confirm all fields I haven&apos;t changed
                </label>
                <div className="flex items-center gap-3">
                  {err && (
                    <span role="alert" className="text-sm font-medium text-bad">
                      {err}
                    </span>
                  )}
                  <Button size="lg" loading={busy} onClick={submit}>
                    Submit for verification
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </>
      )}
      {step === 3 && offerId && (
        <Card>
          <CardBody className="py-14 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-ok" />
            <h2 className="mt-3 text-xl font-semibold text-navy">Submitted for verification</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate">
              Your confirmed details were applied to the offer. If a company is linked, it can now confirm the offer.
              You&apos;ll be notified when its status changes.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href={`/candidate/offers/${offerId}`} className={LinkButtonClass("primary")}>
                View offer & verification
              </Link>
              {/* full reload on purpose: resets the wizard state */}
              <a href="/candidate/upload" className={LinkButtonClass("outline")}>
                Upload another
              </a>
            </div>
            <p className="mt-4">
              <Mono className="text-slate">{docId}</Mono>
            </p>
          </CardBody>
        </Card>
      )}
    </>
  );
}

export default function UploadPage() {
  return (
    <Suspense>
      <Wizard />
    </Suspense>
  );
}
