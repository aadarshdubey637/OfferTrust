"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FileUpload } from "@/components/shared/file-upload";
import { PageHeader } from "@/components/shared/page";
import { Stepper } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { describeError } from "@/lib/api/client";
import { Offers } from "@/lib/api/endpoints";
import { formatDate, formatMoney } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";

const num = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? undefined : Number(v)),
  z.number().nonnegative("Must be 0 or more").max(1e11).optional(),
);
const schema = z
  .object({
    candidate_email: z.string().email("Enter the candidate's registered email"),
    job_title: z.string().min(2, "Enter the job title").max(200),
    department: z.string().max(200).optional(),
    location: z.string().max(200).optional(),
    employment_type: z.string().max(60).optional(),
    offer_reference: z.string().max(120).optional(),
    currency: z.string().length(3, "3-letter code, e.g. INR"),
    annual_ctc: num,
    fixed: num,
    variable: num,
    bonus: num,
    benefits: z.string().max(500).optional(),
    issue_date: z.string().optional(),
    joining_date: z.string().optional(),
    expiry_date: z.string().optional(),
  })
  .refine((v) => !v.issue_date || !v.joining_date || v.joining_date >= v.issue_date, {
    path: ["joining_date"],
    message: "Joining can't be before the issue date",
  })
  .refine((v) => !v.issue_date || !v.expiry_date || v.expiry_date >= v.issue_date, {
    path: ["expiry_date"],
    message: "Expiry can't be before the issue date",
  });
type V = z.input<typeof schema>;
type Out = z.output<typeof schema>;

const STEPS: { name: string; fields: (keyof V)[] }[] = [
  { name: "Candidate", fields: ["candidate_email"] },
  { name: "Job", fields: ["job_title", "department", "location", "employment_type", "offer_reference"] },
  { name: "Compensation", fields: ["currency", "annual_ctc", "fixed", "variable", "bonus", "benefits"] },
  { name: "Dates", fields: ["issue_date", "joining_date", "expiry_date"] },
  { name: "Document", fields: [] },
  { name: "Review", fields: [] },
];

export default function CreateOffer() {
  const { active } = useActiveOrg();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; offertrust_id: string; status: string; docError?: string } | null>(
    null,
  );
  const {
    register,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<V, unknown, Out>({
    resolver: zodResolver(schema),
    defaultValues: { currency: "INR" },
    mode: "onTouched",
  });

  async function next() {
    if (await trigger(STEPS[step].fields as never)) setStep((s) => s + 1);
  }
  async function issue() {
    if (!active) return;
    if (!(await trigger())) {
      setStep(0);
      return;
    }
    const v = schema.parse(getValues());
    setBusy(true);
    setErr(null);
    try {
      const comp: Record<string, unknown> = { currency: v.currency.toUpperCase() };
      if (v.annual_ctc !== undefined) comp.annual_ctc = v.annual_ctc;
      if (v.fixed !== undefined) comp.fixed_compensation = v.fixed;
      if (v.variable !== undefined) comp.variable_compensation = v.variable;
      if (v.bonus !== undefined) comp.bonus = v.bonus;
      if (v.benefits)
        comp.benefits = v.benefits
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      const body: Record<string, unknown> = {
        organization_id: active.id,
        candidate_email: v.candidate_email.trim(),
        job_title: v.job_title,
        currency: v.currency.toUpperCase(),
        compensation: comp,
      };
      for (const k of [
        "department",
        "location",
        "employment_type",
        "offer_reference",
        "issue_date",
        "joining_date",
        "expiry_date",
      ] as const)
        if (v[k]) body[k] = v[k];
      const o = await Offers.create(body);
      let docError: string | undefined;
      if (file) {
        try {
          await Offers.upload(o.id, file);
        } catch (e) {
          docError = describeError(e);
        }
      }
      setDone({ id: o.id, offertrust_id: o.offertrust_id, status: o.verification_status, docError });
    } catch (e) {
      setErr(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Card>
        <CardBody className="py-14 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-ok" />
          <h2 className="mt-3 font-display text-2xl text-ink">Offer issued</h2>
          <p className="mt-1 font-mono text-sm text-slate">{done.offertrust_id}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate">
            Verification status:{" "}
            <span className="font-medium text-ink">{done.status.replace(/_/g, " ").toLowerCase()}</span>.{" "}
            {done.status !== "VERIFIED" && "It becomes verified once your organization is verified."}
          </p>
          {done.docError && (
            <p role="alert" className="mx-auto mt-3 max-w-md rounded-lg bg-warn-soft p-3 text-sm text-warn-ink">
              The offer was created but the document upload failed: {done.docError}. You can upload it from the offer
              page.
            </p>
          )}
          <div className="mt-6 flex justify-center gap-3">
            <Link href={`/company/offers/${done.id}`} className={LinkButtonClass("primary")}>
              Open offer
            </Link>
            <Link href="/company/offers" className={LinkButtonClass("outline")}>
              All offers
            </Link>
          </div>
        </CardBody>
      </Card>
    );
  }
  const v = getValues();
  const e = (k: keyof V) => errors[k]?.message as string | undefined;
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Offers", href: "/company/offers" }, { label: "Issue an offer" }]}
        title="Issue an offer"
        subtitle="The candidate receives it in their OfferTrust account. Compensation is visible only to them and your organization."
      />
      {!active && (
        <p role="alert" className="mb-4 rounded-xl bg-warn-soft p-4 text-sm text-warn-ink">
          Register your organization before issuing offers.
        </p>
      )}
      <Stepper steps={STEPS.map((s) => s.name)} current={step} />
      <Card>
        <CardHeader eyebrow={`Step ${step + 1} of ${STEPS.length}`} title={STEPS[step].name} />
        <CardBody className="space-y-4">
          <div className={step === 0 ? "space-y-4" : "hidden"}>
            <Field
              label="Candidate email"
              htmlFor="candidate_email"
              error={e("candidate_email")}
              hint="The candidate must already have an OfferTrust account."
              required
            >
              <Input id="candidate_email" type="email" {...register("candidate_email")} />
            </Field>
          </div>
          <div className={step === 1 ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
            <Field label="Job title" htmlFor="job_title" error={e("job_title")} required>
              <Input id="job_title" {...register("job_title")} />
            </Field>
            <Field label="Department">
              <Input {...register("department")} />
            </Field>
            <Field label="Location">
              <Input {...register("location")} />
            </Field>
            <Field label="Employment type">
              <Select {...register("employment_type")}>
                <option value="">—</option>
                <option>Full-time</option>
                <option>Part-time</option>
                <option>Contract</option>
                <option>Internship</option>
              </Select>
            </Field>
            <Field label="Your offer reference" hint="Used to match what candidates upload">
              <Input {...register("offer_reference")} />
            </Field>
          </div>
          <div className={step === 2 ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
            <Field label="Currency" error={e("currency")} required>
              <Input maxLength={3} {...register("currency")} />
            </Field>
            <Field label="Annual CTC" error={e("annual_ctc")}>
              <Input type="number" min={0} inputMode="numeric" {...register("annual_ctc")} />
            </Field>
            <Field label="Fixed pay" error={e("fixed")}>
              <Input type="number" min={0} {...register("fixed")} />
            </Field>
            <Field label="Variable pay" error={e("variable")}>
              <Input type="number" min={0} {...register("variable")} />
            </Field>
            <Field label="Bonus" error={e("bonus")}>
              <Input type="number" min={0} {...register("bonus")} />
            </Field>
            <Field label="Benefits" hint="Comma separated">
              <Input {...register("benefits")} />
            </Field>
          </div>
          <div className={step === 3 ? "grid gap-4 sm:grid-cols-3" : "hidden"}>
            <Field label="Issue date">
              <Input type="date" {...register("issue_date")} />
            </Field>
            <Field label="Joining date" error={e("joining_date")}>
              <Input type="date" {...register("joining_date")} />
            </Field>
            <Field label="Offer valid until" error={e("expiry_date")}>
              <Input type="date" {...register("expiry_date")} />
            </Field>
          </div>
          {step === 4 && (
            <div>
              <p className="mb-3 text-sm text-slate">
                Optionally attach the signed offer letter (PDF). It is stored privately and fingerprinted for integrity.
              </p>
              <FileUpload file={file} onFile={setFile} />
            </div>
          )}
          {step === 5 && (
            <div className="space-y-3 text-sm">
              <p className="font-medium text-navy">Review before issuing</p>
              <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {[
                  ["Candidate", v.candidate_email],
                  ["Job title", v.job_title],
                  ["Location", v.location],
                  ["Reference", v.offer_reference],
                  ["Annual CTC", v.annual_ctc ? formatMoney(Number(v.annual_ctc), v.currency) : "—"],
                  [
                    "Fixed / Variable",
                    `${v.fixed ? formatMoney(Number(v.fixed), v.currency) : "—"} / ${v.variable ? formatMoney(Number(v.variable), v.currency) : "—"}`,
                  ],
                  ["Issue date", formatDate(v.issue_date)],
                  ["Joining date", formatDate(v.joining_date)],
                  ["Document", file?.name ?? "None"],
                ].map(([k, val]) => (
                  <div key={k as string}>
                    <dt className="text-xs text-slate">{k}</dt>
                    <dd className="text-navy">{(val as string) || "—"}</dd>
                  </div>
                ))}
              </dl>
              {err && (
                <p role="alert" className="rounded-lg bg-bad-soft p-3 font-medium text-bad">
                  {err}
                </p>
              )}
            </div>
          )}
          <div className="flex justify-between border-t border-line pt-4">
            <Button variant="outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={next}>Continue</Button>
            ) : (
              <Button loading={busy} disabled={!active} onClick={issue}>
                Issue offer
              </Button>
            )}
          </div>
        </CardBody>
      </Card>
    </>
  );
}
