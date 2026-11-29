"use client";

import { motion } from "framer-motion";
import { Check, Copy, EyeOff, Lock, QrCode, ShieldCheck, ShieldX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Mono } from "@/components/ui/misc";
import { Credentials } from "@/lib/api/endpoints";
import type { Compensation, PublicCredential, TimelineItem } from "@/lib/api/types";
import { formatDate, formatDateTime, formatMoney, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          toast.success("Copied to clipboard");
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Could not copy");
        }
      }}
    >
      {done ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />} {label}
    </Button>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  danger,
  loading,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      {children}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

const EVENT_LABEL: Record<string, string> = {
  OFFER_CREATED: "Offer created",
  OFFER_ISSUED: "Offer issued by organization",
  OFFER_ACCEPTED: "Offer accepted",
  OFFER_DECLINED: "Offer declined",
  OFFER_WITHDRAWN: "Offer withdrawn",
  OFFER_AMENDED: "Offer amended",
  OFFER_EXPIRED: "Offer expired",
  CANDIDATE_JOINED: "Candidate joined",
  STATUS_CHANGED: "Verification status changed",
  CHECKS_RUN: "Verification checks run",
  ISSUER_CONFIRMATION: "Issuer confirmation recorded",
  CREDENTIAL_ISSUED: "Verification credential issued",
  ADMIN_REVIEW: "Reviewer action",
  WARNINGS_ACKNOWLEDGED: "Reviewer acknowledged warnings",
  INVESTIGATION_DECISION: "Investigation decision",
  APPEAL_OVERTURNED: "Appeal overturned the decision",
};

export function VerificationTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="relative space-y-5 border-l border-line pl-6">
      {items.map((t, i) => {
        const major =
          t.kind === "LIFECYCLE" ||
          t.event_type === "STATUS_CHANGED" ||
          t.event_type === "CREDENTIAL_ISSUED" ||
          t.event_type === "ISSUER_CONFIRMATION";
        return (
          <motion.li
            key={`${t.created_at}-${i}`}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: Math.min(i * 0.03, 0.4) }}
            className="relative"
          >
            <span
              className={cn(
                "absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-white ring-1",
                major ? "bg-brand ring-brand" : "bg-dot-idle ring-dot-idle",
              )}
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-navy">{EVENT_LABEL[t.event_type] ?? titleCase(t.event_type)}</p>
            {t.new_state && t.new_state !== t.previous_state && (
              <p className="text-[13px] text-slate">
                {t.previous_state ? `${titleCase(t.previous_state)} → ` : ""}
                <span className="font-medium text-ink">{titleCase(t.new_state)}</span>
              </p>
            )}
            {t.reason && <p className="mt-0.5 text-[13px] text-slate">{t.reason}</p>}
            <p className="mt-0.5 text-xs text-slate">{formatDateTime(t.created_at)}</p>
          </motion.li>
        );
      })}
    </ol>
  );
}

export function CompensationBreakdown({ comp, currency }: { comp: Compensation | null; currency?: string | null }) {
  if (!comp) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-line bg-surface-subtle p-4">
        <Lock className="mt-0.5 h-4 w-4 text-slate" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-navy">Compensation is private</p>
          <p className="text-[13px] text-slate">
            Access is controlled by the candidate. It is shown only when you are authorized.
          </p>
        </div>
      </div>
    );
  }
  const cur = comp.currency || currency;
  const rows: [string, number | null][] = [
    ["Fixed", comp.fixed_compensation],
    ["Variable", comp.variable_compensation],
    ["Bonus", comp.bonus],
  ];
  const total = comp.annual_ctc;
  return (
    <div>
      <p className="text-xs font-medium text-slate">Annual CTC</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-navy">{formatMoney(total, cur)}</p>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {rows.map(([k, v]) => (
          <div key={k} className="rounded-lg bg-muted p-3">
            <dt className="text-xs text-slate">{k}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-navy">
              {formatMoney(v, cur)}
              {total && v ? (
                <span className="block text-[11px] font-normal text-slate">
                  {Math.round((v / total) * 100)}% of CTC
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {comp.benefits && comp.benefits.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-slate">Benefits</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {comp.benefits.map((b) => (
              <li key={b} className="rounded-md bg-muted px-2 py-1 text-xs text-ink">
                {b}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export const PERMISSION_LABEL: Record<string, string> = {
  VIEW_OFFER_EXISTENCE: "That the offer exists",
  VIEW_COMPANY: "Company",
  VIEW_ROLE: "Job title & employment type",
  VIEW_OFFER_STATUS: "Offer & verification status",
  VIEW_COMPENSATION: "Compensation breakdown",
  VIEW_DATES: "Issue, joining & expiry dates",
  VIEW_DOCUMENT: "Original document",
};
export const SUPPORTED_PERMISSIONS = Object.keys(PERMISSION_LABEL).filter((p) => p !== "VIEW_DOCUMENT");

export function PermissionList({ permissions }: { permissions: string[] }) {
  return (
    <ul className="space-y-1.5">
      {permissions.map((p) => (
        <li key={p} className="flex items-center gap-2 text-sm text-ink">
          <Check className="h-4 w-4 text-ok" aria-hidden="true" />
          {PERMISSION_LABEL[p] ?? titleCase(p)}
          {p === "VIEW_COMPENSATION" && (
            <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[11px] font-medium text-warn-ink">Sensitive</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CredentialCard({ cred, compact }: { cred: PublicCredential; compact?: boolean }) {
  const [qr, setQr] = useState(false);
  const ok = cred.valid;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="relative overflow-hidden rounded-2xl border border-forest-line bg-linear-to-br from-forest to-forest-deep p-6 text-white shadow-pop"
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <LogoMark size={30} />
          <div>
            <p className="font-display text-base">OfferTrust Verification Passport</p>
            <p className="text-[11px] text-forest-ink">Informational record · not a legal certificate</p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
            ok ? "bg-cream text-forest" : "bg-bad text-white",
          )}
        >
          {ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldX className="h-3.5 w-3.5" />}
          {ok ? "Valid" : "Not valid"}
        </span>
      </div>

      <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold">Credential ID</p>
      <p className="mt-1 font-mono text-xl sm:text-2xl">{cred.credential_id}</p>

      <dl className={cn("mt-6 grid gap-x-8 gap-y-4", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
        {[
          ["Issuer", cred.issuer_name],
          ["Issuer status", titleCase(cred.issuer_verification_state)],
          ["Offer", titleCase(cred.offer_validity)],
          ["Integrity", titleCase(cred.integrity_state)],
          ["Verification level", titleCase(cred.verification_level)],
          ["Revocation", titleCase(cred.revocation_state)],
          ["Issued", formatDate(cred.issued_at)],
          ["Expires", formatDate(cred.expires_at)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-[11px] text-forest-ink">{k}</dt>
            <dd className="mt-0.5 text-sm font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-forest-line pt-4">
        <button
          onClick={() => setQr(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
        >
          <QrCode className="h-3.5 w-3.5" /> Show QR
        </button>
        <button
          onClick={() =>
            navigator.clipboard.writeText(cred.credential_id).then(() => toast.success("Credential ID copied"))
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
        >
          <Copy className="h-3.5 w-3.5" /> Copy ID
        </button>
        <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-forest-ink">
          <EyeOff className="h-3 w-3" /> No salary or personal data
        </span>
      </div>
      <Dialog
        open={qr}
        onClose={() => setQr(false)}
        title="Scan to verify"
        description="This QR code encodes only the public verification link — no private data."
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={Credentials.qrUrl(cred.credential_id)}
          alt={`QR code for credential ${cred.credential_id}`}
          className="mx-auto h-56 w-56 rounded-lg border border-line"
        />
        <p className="mt-3 text-center">
          <Mono>{cred.credential_id}</Mono>
        </p>
      </Dialog>
    </motion.div>
  );
}

/** Horizontal progress steps. Completed = check, current = filled number, upcoming = muted. Text labels stay visible from the sm breakpoint up. */
export function Stepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="mb-8 flex items-center gap-2" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-2" aria-current={i === current ? "step" : undefined}>
          <span
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
              i < current ? "bg-brand text-white" : i === current ? "bg-ink text-white" : "bg-muted text-slate",
            )}
          >
            {i < current ? <Check className="h-4 w-4" aria-label="Completed" /> : i + 1}
          </span>
          <span className={cn("hidden text-sm font-medium sm:block", i === current ? "text-ink" : "text-slate")}>
            {s}
          </span>
          {i < steps.length - 1 && (
            <span className={cn("h-px flex-1", i < current ? "bg-brand" : "bg-line")} aria-hidden="true" />
          )}
        </li>
      ))}
    </ol>
  );
}
