"use client";

import { useQueryClient } from "@tanstack/react-query";
import { animate, useReducedMotion } from "framer-motion";
import { Clock, ExternalLink, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CheckResultBadge,
  ConsentBadge,
  LifecycleBadge,
  VerificationBadge,
  verificationHint,
} from "@/components/shared/status";
import { PERMISSION_LABEL, PermissionList, VerificationTimeline } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Dialog, Drawer } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/form";
import { Mono, Skeleton } from "@/components/ui/misc";
import { Consents } from "@/lib/api/endpoints";
import type { Consent, Offer } from "@/lib/api/types";
import { formatDate, titleCase } from "@/lib/format";
import { useAction, useTimeline, useVerification } from "@/lib/hooks/queries";

/** Counts up once on mount (instant when the user prefers reduced motion). */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !ref.current) return;
    done.current = true;
    if (reduce) {
      ref.current.textContent = String(value);
      return;
    }
    const c = animate(0, value, {
      duration: 0.8,
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = String(Math.round(v));
      },
    });
    return () => c.stop();
  }, [value, reduce]);
  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}

/** "2d 4h" / "3h 12m" until the given time; ticks every 30s. */
export function useCountdown(iso: string | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "expired";
  const m = Math.floor(ms / 60000),
    h = Math.floor(m / 60),
    d = Math.floor(h / 24);
  return d > 0 ? `${d}d ${h % 24}h` : h > 0 ? `${h}h ${m % 60}m` : `${Math.max(m, 1)}m`;
}

export function Countdown({ iso }: { iso: string | null }) {
  const t = useCountdown(iso);
  if (!t) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {t === "expired" ? "Expired" : `Expires in ${t}`}
    </span>
  );
}

export const CHECK_LABEL: Record<string, string> = {
  ORGANIZATION_IDENTITY: "Issuer identity",
  ISSUER_CONFIRMATION: "Issuer confirmation",
  OFFER_REFERENCE: "Reference match",
  CANDIDATE_MATCH: "Candidate match",
  DOCUMENT_INTEGRITY: "Document integrity",
  DUPLICATE: "Duplicate check",
  INCONSISTENCY: "Consistency",
  PROMPT_INJECTION: "Hostile-content screen",
  LIFECYCLE: "Lifecycle",
  ENTITY_FLAG: "Review flags",
  DOCUMENT_FORENSICS: "Document forensics",
  SENDER_IDENTITY: "Sender identity",
  AI_ADVISORY: "AI observations",
};

/** Right-side quick view: summary, verification checks with reasons, timeline and links. Uses existing read endpoints only. */
export function OfferDrawer({
  offer,
  onClose,
  base,
}: {
  offer: Offer | null;
  onClose: () => void;
  base: "/candidate" | "/company";
}) {
  const id = offer?.id ?? "";
  const ver = useVerification(id);
  const tl = useTimeline(id);
  if (!offer) return null;
  return (
    <Drawer
      open
      onClose={onClose}
      title={offer.job_title}
      description={`${offer.organization_name ?? offer.claimed_company_name ?? "Company not linked"} · ${offer.offertrust_id}`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <LifecycleBadge status={offer.current_offer_status} />
          <VerificationBadge status={offer.verification_status} />
        </div>
        <p className="text-sm text-slate">{verificationHint(offer.verification_status)}</p>
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink">Verification checks</h3>
          {ver.isLoading ? (
            <Skeleton className="h-32" />
          ) : ver.error ? (
            <p className="text-sm text-bad">Couldn&apos;t load the checks. Close and reopen to retry.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {ver.data!.checks.map((c) => (
                <li key={c.check_type} className="flex items-start justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      {CHECK_LABEL[c.check_type] ?? titleCase(c.check_type)}
                    </p>
                    <p className="text-sm text-slate">{c.explanation}</p>
                  </div>
                  <CheckResultBadge result={c.result} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink">Timeline</h3>
          {tl.isLoading ? <Skeleton className="h-24" /> : tl.data && <VerificationTimeline items={tl.data.slice(-6)} />}
        </section>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Link href={`${base}/offers/${offer.id}`} className={LinkButtonClass("primary", "sm")}>
            <ExternalLink className="h-4 w-4" /> Open full offer
          </Link>
          {ver.data?.credential_eligible && (
            <Link href={`${base}/credentials`} className={LinkButtonClass("soft", "sm")}>
              <ShieldCheck className="h-4 w-4" /> View passport
            </Link>
          )}
        </div>
      </div>
    </Drawer>
  );
}

const DURATIONS = [
  ["1", "24 hours"],
  ["7", "7 days"],
  ["30", "30 days"],
] as const; // the API takes whole days, so 24h is sent as 1 day

/** Approve with field and duration choice, using the existing consent API. */
export function ApproveConsentDialog({ consent, onClose }: { consent: Consent | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [sel, setSel] = useState<string[] | null>(null);
  const [days, setDays] = useState("7");
  const perms = sel ?? consent?.permissions ?? [];
  const approve = useAction(
    () =>
      Consents.approve(consent!.id, {
        permissions: perms.length === consent!.permissions.length ? undefined : perms,
        expires_in_days: Number(days),
      }),
    {
      success: "Access approved",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["consents"] });
        setSel(null);
        onClose();
      },
    },
  );
  if (!consent) return null;
  return (
    <Dialog
      open
      onClose={() => {
        setSel(null);
        onClose();
      }}
      title="Approve access"
      description="Choose what to share and for how long. You can revoke any time."
    >
      <div className="space-y-4">
        <p className="rounded-lg bg-muted p-3 text-sm text-ink">
          <span className="font-semibold">Purpose: </span>
          {consent.purpose}
        </p>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">Fields to share</legend>
          <div className="space-y-2">
            {consent.permissions.map((p) => (
              <label key={p} className="flex items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand"
                  checked={perms.includes(p)}
                  onChange={(e) => setSel(e.target.checked ? [...perms, p] : perms.filter((x) => x !== p))}
                />
                {PERMISSION_LABEL[p] ?? p}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Access for">
          <Select value={days} onChange={(e) => setDays(e.target.value)}>
            {DURATIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={perms.length === 0} loading={approve.isPending} onClick={() => approve.mutate(undefined)}>
            Approve for {DURATIONS.find(([v]) => v === days)![1]}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Revoke is final on the server (access stops immediately), so the toast offers a fresh request path instead of a fake undo. */
export function useRevoke() {
  const qc = useQueryClient();
  return useAction((id: string) => Consents.revoke(id), {
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["consents"] });
      toast.success("Access revoked. It is blocked immediately.", {
        description: "To share again, the recruiter must send a new request.",
        duration: 6000,
      });
    },
  });
}

export function ConsentRow({
  c,
  onApprove,
  onReject,
  onRevoke,
}: {
  c: Consent;
  onApprove?: (c: Consent) => void;
  onReject?: (c: Consent) => void;
  onRevoke?: (c: Consent) => void;
}) {
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ConsentBadge status={c.status} />
            {c.status === "ACTIVE" && <Countdown iso={c.expires_at} />}
          </div>
          <p className="mt-2 text-sm text-ink">
            <span className="font-semibold">Purpose:</span> {c.purpose}
          </p>
          <div className="mt-2">
            <PermissionList permissions={c.permissions} />
          </div>
          <p className="mt-1.5 text-xs text-slate">
            {c.scope === "ALL_OFFERS" ? "All your offers" : "One offer"} · requested {formatDate(c.requested_at)}
          </p>
        </div>
        <div className="flex gap-2">
          {c.status === "REQUESTED" && onReject && (
            <Button size="sm" variant="outline" onClick={() => onReject(c)}>
              Deny
            </Button>
          )}
          {c.status === "REQUESTED" && onApprove && (
            <Button size="sm" onClick={() => onApprove(c)}>
              Approve…
            </Button>
          )}
          {c.status === "ACTIVE" && onRevoke && (
            <Button size="sm" variant="danger" onClick={() => onRevoke(c)}>
              Revoke access
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
export { Mono };
