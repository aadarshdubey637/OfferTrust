"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Flag, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Mono, Pill } from "@/components/ui/misc";
import { Fraud } from "@/lib/api/endpoints";
import type { FraudReport } from "@/lib/api/types";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { useAction, useAppeals, useFraudReports } from "@/lib/hooks/queries";
import { useQuery } from "@tanstack/react-query";

export const CATEGORIES: [string, string][] = [
  ["FAKE_OFFER", "Fake offer"],
  ["COMPANY_IMPERSONATION", "Company impersonation"],
  ["RECRUITER_IMPERSONATION", "Recruiter impersonation"],
  ["MISLEADING_COMPENSATION", "Misleading compensation"],
  ["DUPLICATE_DOCUMENT", "Duplicate document"],
  ["SUSPICIOUS_PROCESS", "Suspicious recruitment process"],
  ["OTHER", "Other"],
];
const STATUS_TONE = {
  SUBMITTED: "brand",
  TRIAGED: "brand",
  INVESTIGATING: "warn",
  NEEDS_EVIDENCE: "warn",
  RESOLVED: "ok",
  DISMISSED: "neutral",
} as const;

const schema = z.object({
  category: z.string().min(1),
  description: z.string().min(20, "Describe what happened (at least 20 characters)").max(4000),
  offer_reference: z.string().max(40).optional(),
  reported_entity_label: z.string().max(300).optional(),
  reported_contact: z.string().max(200).optional(),
});
type V = z.infer<typeof schema>;

function ReportForm({ open, onClose, defaultOffer }: { open: boolean; onClose: () => void; defaultOffer?: string }) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<V>({
    resolver: zodResolver(schema),
    defaultValues: { category: "FAKE_OFFER", offer_reference: defaultOffer ?? "" },
  });
  const create = useAction(
    (v: V) => {
      const body: Record<string, unknown> = { category: v.category, description: v.description };
      if (v.offer_reference) body.offer_reference = v.offer_reference.trim();
      if (v.reported_entity_label) body.reported_entity_label = v.reported_entity_label;
      if (v.reported_contact) body.reported_contact = v.reported_contact;
      return Fraud.create(body);
    },
    {
      success: "Report submitted. A reviewer will look at it.",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["fraud-reports"] });
        reset();
        onClose();
      },
    },
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Report a suspicious offer"
      description="Reports are reviewed by people. Nobody is flagged automatically, and your identity is not shared with the reported party."
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-4" noValidate>
        <Field label="Category">
          <Select {...register("category")}>
            {CATEGORIES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="What happened?" error={errors.description?.message} required>
          <Textarea
            {...register("description")}
            placeholder="Describe the offer, who contacted you, and what seemed wrong."
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Related offer ID or credential ID" hint="OT-… or OTC-…">
            <Input {...register("offer_reference")} />
          </Field>
          <Field label="Company or recruiter name">
            <Input {...register("reported_entity_label")} />
          </Field>
        </div>
        <Field
          label="Contact used by the sender (optional)"
          hint="Phone or email. Stored only as a one-way hash for pattern detection."
        >
          <Input {...register("reported_contact")} />
        </Field>
        <p className="text-xs text-slate">
          At least one of: related offer, company/recruiter name or contact is needed so reviewers know who you are
          reporting.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending}>
            Submit report
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ReportDetail({ r, onClose }: { r: FraudReport | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const detail = useQuery({ queryKey: ["fraud-report", r?.id], queryFn: () => Fraud.get(r!.id), enabled: !!r });
  const add = useAction(
    () =>
      Fraud.addEvidence(r!.id, {
        kind: "NOTE",
        description: text.slice(0, 200) || "Additional information",
        content: text,
      }),
    {
      success: "Evidence added",
      onSuccess: () => {
        setText("");
        qc.invalidateQueries({ queryKey: ["fraud-report", r?.id] });
      },
    },
  );
  if (!r) return null;
  const open = !["RESOLVED", "DISMISSED"].includes(r.status);
  return (
    <Dialog
      open
      onClose={onClose}
      title={titleCase(r.category)}
      description={`Filed ${formatDateTime(r.created_at)}`}
      className="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Pill tone={STATUS_TONE[r.status]}>{titleCase(r.status)}</Pill>
          <span className="text-xs text-slate">
            Report ID <Mono>{r.id.slice(0, 8)}</Mono>
          </span>
        </div>
        <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm text-ink">{r.description}</p>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate">Your evidence</p>
          {detail.isLoading ? (
            <p className="text-sm text-slate">Loading…</p>
          ) : detail.data?.evidence.length ? (
            <ul className="space-y-2">
              {detail.data.evidence.map((e) => (
                <li key={e.id} className="rounded-lg border border-line p-3 text-sm">
                  <span className="font-medium text-navy">{titleCase(e.kind)}</span> ·{" "}
                  <span className="text-xs text-slate">{formatDate(e.created_at)}</span>
                  <p className="mt-1 whitespace-pre-wrap text-slate">{e.content ?? e.description}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate">No evidence attached yet.</p>
          )}
        </div>
        {open && (
          <div className="space-y-2">
            <Field label="Add more information">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} />
            </Field>
            <Button
              size="sm"
              disabled={text.trim().length < 3}
              loading={add.isPending}
              onClick={() => add.mutate(undefined)}
            >
              Attach
            </Button>
          </div>
        )}
        <p className="text-xs text-slate">
          Investigation details are confidential. You&apos;ll be notified of the outcome.
        </p>
      </div>
    </Dialog>
  );
}

function Inner({ subtitle }: { subtitle: string }) {
  const sp = useSearchParams();
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(!!sp.get("offer"));
  const [sel, setSel] = useState<FraudReport | null>(null);
  const [appealCase, setAppealCase] = useState<string | null>(sp.get("appeal"));
  const [grounds, setGrounds] = useState("");
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useFraudReports({ limit: 10, offset });
  const appeals = useAppeals({ limit: 20 });
  const appeal = useAction(() => Fraud.submitAppeal(appealCase!, grounds), {
    success: "Appeal submitted",
    onSuccess: () => {
      setAppealCase(null);
      setGrounds("");
      qc.invalidateQueries({ queryKey: ["appeals"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Fraud reports"
        subtitle={subtitle}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New report
          </Button>
        }
      />
      <Card>
        <CardHeader title="Your reports" />
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} compact />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<Flag className="h-6 w-6" />}
            title="No fraud reports found"
            message="If something about an offer or recruiter seems wrong, report it. Reviewers investigate with evidence."
            action={
              <Button size="sm" onClick={() => setCreating(true)}>
                Report an issue
              </Button>
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {data!.items.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => setSel(r)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[#FAFBFC]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-navy">{titleCase(r.category)}</p>
                      <p className="line-clamp-1 text-[13px] text-slate">{r.description}</p>
                      <p className="mt-0.5 text-xs text-slate">{formatDate(r.created_at)}</p>
                    </div>
                    <Pill tone={STATUS_TONE[r.status]}>{titleCase(r.status)}</Pill>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader
          title="Appeals"
          description="If a decision affected your offer or organization, you can appeal it. A different reviewer will examine it."
          action={
            <Button variant="outline" size="sm" onClick={() => setAppealCase("")}>
              Submit an appeal
            </Button>
          }
        />
        {appeals.data && appeals.data.items.length > 0 ? (
          <ul className="divide-y divide-line">
            {appeals.data.items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
                <span className="text-ink">Appeal filed {formatDate(a.created_at)}</span>
                <Pill tone={a.status === "OVERTURNED" ? "ok" : a.status === "UPHELD" ? "bad" : "warn"}>
                  {titleCase(a.status)}
                </Pill>
              </li>
            ))}
          </ul>
        ) : (
          <CardBody className="text-sm text-slate">No appeals submitted.</CardBody>
        )}
      </Card>

      <ReportForm open={creating} onClose={() => setCreating(false)} defaultOffer={sp.get("offer") ?? undefined} />
      <ReportDetail r={sel} onClose={() => setSel(null)} />
      <Dialog
        open={appealCase !== null}
        onClose={() => setAppealCase(null)}
        title="Appeal a decision"
        description="Explain why the decision should be reviewed. Include any new information."
      >
        <div className="space-y-4">
          <Field label="Case ID" hint="Provided in your notification about the decision." required>
            <Input
              value={appealCase ?? ""}
              onChange={(e) => setAppealCase(e.target.value.trim())}
              className="font-mono"
            />
          </Field>
          <Field
            label="Grounds for appeal"
            required
            error={grounds.length > 0 && grounds.length < 20 ? "At least 20 characters" : undefined}
          >
            <Textarea value={grounds} onChange={(e) => setGrounds(e.target.value)} maxLength={3000} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAppealCase(null)}>
              Cancel
            </Button>
            <Button
              disabled={!appealCase || grounds.length < 20}
              loading={appeal.isPending}
              onClick={() => appeal.mutate(undefined)}
            >
              Submit appeal
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function ReportsView({ subtitle }: { subtitle: string }) {
  return (
    <Suspense>
      <Inner subtitle={subtitle} />
    </Suspense>
  );
}
