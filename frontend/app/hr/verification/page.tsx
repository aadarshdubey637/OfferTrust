"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, KeyRound, Lock, ScanSearch, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PageHeader } from "@/components/shared/page";
import { PERMISSION_LABEL } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Mono } from "@/components/ui/misc";
import { Hr, Credentials } from "@/lib/api/endpoints";
import type { VerifyResponse } from "@/lib/api/types";
import { formatDateTime, titleCase } from "@/lib/format";
import { useAction } from "@/lib/hooks/queries";
import { useActiveOrg } from "@/lib/hooks/org";
import { Result } from "@/components/hr/verify-result";
import { PUBLIC_CLAIMS, GATED, CONTEXTS } from "@/components/hr/verify-claims";

function Workspace() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const { active } = useActiveOrg();
  const [cid, setCid] = useState(sp.get("credential") ?? "");
  const [claims, setClaims] = useState<string[]>([
    "ISSUER",
    "CREDENTIAL_VALIDITY",
    "OFFER_STATUS",
    "DOCUMENT_INTEGRITY",
    "REVOCATION",
  ]);
  const [ctx, setCtx] = useState("recruitment");
  const [res, setRes] = useState<VerifyResponse | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [purpose, setPurpose] = useState("Pre-employment offer verification");
  const [days, setDays] = useState("30");
  const toggle = (k: string) => setClaims((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]));

  const verify = useAction(
    () =>
      Credentials.verify({
        credential_id: cid.trim().toUpperCase(),
        requested_claims: claims,
        verification_context: ctx,
        organization_id: active?.id,
      }),
    {
      onSuccess: (r) => {
        setRes(r);
        qc.invalidateQueries({ queryKey: ["verification-requests"] });
      },
    },
  );
  const denied = Object.keys(res?.denied_claims ?? {});
  const neededPerms = Array.from(
    new Set(denied.map((d) => GATED.find((g) => g[0] === d)?.[2]).filter(Boolean)),
  ) as string[];
  const requestConsent = useAction(
    () =>
      Hr.request({
        offer_reference: res!.credential_id,
        permissions: neededPerms,
        purpose,
        expires_in_days: Number(days),
        organization_id: active?.id,
      }),
    {
      success: "Consent request sent to the candidate",
      onSuccess: () => {
        setConsentOpen(false);
        qc.invalidateQueries({ queryKey: ["hr-requests"] });
      },
    },
  );
  const orgOk = active?.verification_status === "VERIFIED";

  return (
    <>
      <PageHeader
        title="Verify a credential"
        subtitle="Check what you need. Salary and personal details stay hidden unless the candidate grants consent."
      />
      {!orgOk && (
        <p
          role="alert"
          className="mb-5 flex items-start gap-2 rounded-xl border border-warn-line bg-warn-soft p-4 text-sm text-warn-ink"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {active
            ? "Your organization isn't verified yet, so verification requests are blocked. "
            : "You need to belong to a verified organization to verify credentials. "}
          <Link href="/hr/organization" className="font-semibold underline">
            Open organization
          </Link>
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <Card>
          <CardHeader eyebrow="Credentials" title="1 · Request verification" />
          <CardBody className="space-y-5">
            <Field label="Credential ID" htmlFor="cid" required>
              <Input
                id="cid"
                value={cid}
                onChange={(e) => setCid(e.target.value)}
                placeholder="OTC-2026-XXXXXXXXXXXX"
                className="font-mono"
              />
            </Field>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">
                Open checks <span className="font-normal text-slate">(no consent needed)</span>
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {PUBLIC_CLAIMS.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={claims.includes(k)}
                      onChange={() => toggle(k)}
                    />
                    {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 flex items-center gap-1.5 text-[13px] font-medium">
                <Lock className="h-3.5 w-3.5" /> Candidate-consent claims
              </legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {GATED.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={claims.includes(k)}
                      onChange={() => toggle(k)}
                    />
                    {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Purpose of verification">
              <Select value={ctx} onChange={(e) => setCtx(e.target.value)}>
                {CONTEXTS.map((c) => (
                  <option key={c} value={c}>
                    {titleCase(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              size="lg"
              className="w-full"
              disabled={!cid.trim() || claims.length === 0 || !orgOk}
              loading={verify.isPending}
              onClick={() => verify.mutate(undefined)}
            >
              <ScanSearch className="h-4 w-4" /> Run verification
            </Button>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader
              eyebrow="Verification"
              title="2 · Result"
              description={
                res
                  ? `Checked ${formatDateTime(res.evaluated_at)} · request ${res.request_id.slice(0, 8)}`
                  : "Results appear here"
              }
            />
            <CardBody>
              {!res ? (
                <p className="text-sm text-slate">
                  Run a verification to see the issuer, status and integrity. This request is recorded and visible to
                  the candidate.
                </p>
              ) : (
                <>
                  <Result r={res} />
                  {denied.length > 0 && (
                    <div className="mt-4 rounded-xl border border-dashed border-line bg-surface-subtle p-4">
                      <p className="flex items-center gap-2 text-sm font-medium text-navy">
                        <Lock className="h-4 w-4" /> Not shared with you
                      </p>
                      <p className="mt-1 text-[13px] text-slate">
                        {denied.map((d) => GATED.find((g) => g[0] === d)?.[1] ?? d).join(", ")} —{" "}
                        {denied.includes("COMPENSATION")
                          ? "Compensation access has not been granted."
                          : "the candidate hasn't granted access."}
                      </p>
                      <Button size="sm" className="mt-3" onClick={() => setConsentOpen(true)}>
                        <KeyRound className="h-4 w-4" /> Request consent
                      </Button>
                    </div>
                  )}
                  <p className="mt-4 flex items-start gap-2 text-xs text-slate">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
                    Results reflect the information available at the time of checking.
                  </p>
                </>
              )}
            </CardBody>
          </Card>
          <Link href="/hr/consent" className={LinkButtonClass("outline", "md", "w-full")}>
            View my consent requests & authorized data
          </Link>
        </div>
      </div>

      <Dialog
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        title="Request candidate consent"
        description="The candidate sees exactly what you ask for and why, and can approve, narrow or decline."
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate">You are requesting</p>
            <ul className="space-y-1 text-sm">
              {neededPerms.map((p) => (
                <li key={p}>• {PERMISSION_LABEL[p]}</li>
              ))}
            </ul>
          </div>
          <Field
            label="Purpose (shown to the candidate)"
            required
            error={purpose.length > 0 && purpose.length < 10 ? "At least 10 characters" : undefined}
          >
            <Textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={500} />
          </Field>
          <Field label="Access duration">
            <Select value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConsentOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={purpose.length < 10}
              loading={requestConsent.isPending}
              onClick={() => requestConsent.mutate(undefined)}
            >
              Send request
            </Button>
          </div>
        </div>
      </Dialog>
      <p className="mt-6 text-xs text-slate">
        <Mono>Tip:</Mono> after the candidate approves, run the verification again to see the newly authorized claims.
      </p>
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Workspace />
    </Suspense>
  );
}
