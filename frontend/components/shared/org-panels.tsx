"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Globe, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ErrorState } from "@/components/shared/page";
import { OrgBadge } from "@/components/shared/status";
import { CopyButton } from "@/components/shared/widgets";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Mono, Skeleton } from "@/components/ui/misc";
import { Orgs } from "@/lib/api/endpoints";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { useAction, useOrgVerification } from "@/lib/hooks/queries";

const schema = z.object({
  legal_name: z.string().min(2, "Enter the legal name").max(300),
  display_name: z.string().max(300).optional(),
  official_domain: z.string().max(255).optional(),
  website: z.string().max(500).optional(),
  registration_identifier: z.string().max(120).optional(),
  industry: z.string().max(120).optional(),
});
type V = z.infer<typeof schema>;

export function CreateOrganizationCard({ onCreated }: { onCreated?: () => void }) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<V>({ resolver: zodResolver(schema) });
  const create = useAction((v: V) => Orgs.create(Object.fromEntries(Object.entries(v).filter(([, x]) => x))), {
    success: "Organization registered. Verification is the next step.",
    onSuccess: () => {
      qc.invalidateQueries();
      onCreated?.();
    },
  });
  return (
    <Card>
      <CardHeader
        title="Register your organization"
        description="Your organization starts unverified. You'll prove ownership of your domain and an OfferTrust reviewer will approve it."
      />
      <CardBody>
        <form onSubmit={handleSubmit((v) => create.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Legal name" error={errors.legal_name?.message} required>
            <Input {...register("legal_name")} placeholder="Acme Technologies Pvt Ltd" />
          </Field>
          <Field label="Display name">
            <Input {...register("display_name")} placeholder="Acme" />
          </Field>
          <Field label="Official domain" hint="e.g. acme.com — used for the DNS ownership check">
            <Input {...register("official_domain")} placeholder="acme.com" />
          </Field>
          <Field label="Website">
            <Input {...register("website")} placeholder="https://acme.com" />
          </Field>
          <Field label="Registration number">
            <Input {...register("registration_identifier")} />
          </Field>
          <Field label="Industry">
            <Input {...register("industry")} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" loading={create.isPending}>
              <Building2 className="h-4 w-4" /> Register organization
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

export function OrgVerificationPanel({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const v = useOrgVerification(orgId);
  const [evidence, setEvidence] = useState("");
  const [note, setNote] = useState("");
  const [dns, setDns] = useState<{ type: string; name: string; value: string } | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["org-verification", orgId] });
    qc.invalidateQueries({ queryKey: ["orgs"] });
    qc.invalidateQueries({ queryKey: ["org", orgId] });
  };
  const submit = useAction((b: Record<string, unknown>) => Orgs.submitVerification(orgId, b), {
    onSuccess: (r) => {
      refresh();
      if (r.dns_record) setDns(r.dns_record as never);
      if (r.outcome) setOutcome(String(r.outcome));
    },
  });
  if (v.isLoading) return <Skeleton className="h-64" />;
  if (v.error || !v.data)
    return (
      <Card>
        <ErrorState error={v.error} onRetry={() => v.refetch()} compact />
      </Card>
    );
  const st = v.data.verification_status;
  const OUT: Record<string, string> = {
    LOOKUP_UNAVAILABLE: "DNS lookup is unavailable right now. Try again shortly.",
    NOT_FOUND: "The TXT record wasn't found yet. DNS changes can take time to propagate.",
    PASSED_AWAITING_REVIEW: "Domain ownership confirmed. An OfferTrust reviewer will now complete the review.",
    SUBMITTED_AWAITING_REVIEW: "Evidence submitted. A reviewer will examine it.",
  };
  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-soft text-brand">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm text-slate">Verification status</p>
              <div className="mt-1">
                <OrgBadge status={st} />
              </div>
            </div>
          </div>
          <p className="max-w-md text-sm text-slate">
            {st === "VERIFIED"
              ? "Your organization can issue offers, confirm candidate-submitted letters and verify credentials."
              : st === "REJECTED" || st === "SUSPENDED"
                ? "Verification is closed. Contact OfferTrust support."
                : "Your organization is awaiting verification. Restricted actions stay unavailable until a reviewer approves it."}
          </p>
        </CardBody>
      </Card>
      {canManage && !["VERIFIED", "REJECTED", "SUSPENDED"].includes(st) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="1 · Prove domain ownership" description="Add a DNS TXT record, then check it." />
            <CardBody className="space-y-3">
              <Button
                variant="outline"
                loading={submit.isPending}
                onClick={() => submit.mutate({ action: "REQUEST_DOMAIN_CHALLENGE" })}
              >
                <Globe className="h-4 w-4" /> Generate challenge
              </Button>
              {dns && (
                <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
                  <p className="text-xs font-medium text-slate">Add this {dns.type} record</p>
                  <p>
                    <span className="text-slate">Name:</span> <Mono>{dns.name}</Mono>
                  </p>
                  <p className="break-all">
                    <span className="text-slate">Value:</span> <Mono>{dns.value}</Mono>
                  </p>
                  <CopyButton value={dns.value} label="Copy value" />
                </div>
              )}
              <Button
                variant="soft"
                loading={submit.isPending}
                onClick={() => submit.mutate({ action: "CHECK_DOMAIN_CHALLENGE" })}
              >
                Check record
              </Button>
              {outcome && (
                <p role="status" className="rounded-lg bg-brand-soft p-3 text-sm text-brand">
                  {OUT[outcome] ?? outcome}
                </p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title="2 · Submit supporting evidence"
              description="References a reviewer can check, e.g. registration numbers or document links."
            />
            <CardBody className="space-y-3">
              <Field label="Evidence references (one per line)">
                <Textarea
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder={"CIN: U12345MH2020PTC123456\nhttps://registry.example/company/123"}
                />
              </Field>
              <Field label="Explanation">
                <Input value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <Button
                loading={submit.isPending}
                disabled={!evidence.trim()}
                onClick={() =>
                  submit.mutate({
                    action: "SUBMIT_EVIDENCE",
                    evidence_references: evidence
                      .split("\n")
                      .map((s) => s.trim())
                      .filter(Boolean),
                    explanation: note || undefined,
                  })
                }
              >
                Submit evidence
              </Button>
            </CardBody>
          </Card>
        </div>
      )}
      <Card>
        <CardHeader title="Verification history" description="Every step is recorded." />
        {v.data.history.length === 0 ? (
          <p className="p-5 text-sm text-slate">No verification activity yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {v.data.history.map((h) => (
              <li key={h.id} className="px-5 py-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-navy">{titleCase(h.method)}</span>
                  <span className="text-xs text-slate">{formatDateTime(h.created_at)}</span>
                </div>
                {h.explanation && <p className="mt-0.5 text-[13px] text-slate">{h.explanation}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export function OrgSummaryCard({
  name,
  legal,
  domain,
  status,
  expires,
}: {
  name: string;
  legal: string;
  domain: string | null;
  status: string;
  expires: string | null;
}) {
  return (
    <Card>
      <CardBody className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-navy text-white">
            <Building2 className="h-6 w-6" />
          </span>
          <div>
            <p className="font-semibold text-navy">{name}</p>
            <p className="text-[13px] text-slate">
              {legal}
              {domain ? ` · ${domain}` : ""}
            </p>
          </div>
        </div>
        <div className="text-right">
          <OrgBadge status={status} />
          {expires && <p className="mt-1 text-xs text-slate">Valid until {formatDate(expires)}</p>}
        </div>
      </CardBody>
    </Card>
  );
}
