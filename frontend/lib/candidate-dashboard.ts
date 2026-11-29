/** Pure helpers for the candidate dashboard. No React, no I/O: everything here is unit-tested. */
import type { Check, Compensation, Consent, ConsentPermission, LifecycleStatus, Offer } from "@/lib/api/types";

const LAKH = 100_000;

/** Rupees to lakhs per annum, one decimal, trailing ".0" dropped: 840000 -> "8.4", 1200000 -> "12". */
export function formatLpa(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const v = Math.round((value / LAKH) * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export interface CtcSplit {
  total: number;
  /** Null when the offer does not state a fixed/variable breakdown. */
  fixed: number | null;
  variable: number | null;
}

/** Total CTC and its fixed/variable split. Returns null when compensation is hidden or missing. Never invents a split. */
export function splitCtc(comp: Compensation | null | undefined): CtcSplit | null {
  if (!comp) return null;
  const f = comp.fixed_compensation;
  const v = comp.variable_compensation;
  const total = comp.annual_ctc ?? (f != null && v != null ? f + v : null);
  if (total == null || total <= 0) return null;
  if (f != null && v != null) return { total, fixed: f, variable: v };
  if (f != null && f <= total) return { total, fixed: f, variable: total - f };
  if (v != null && v <= total) return { total, fixed: total - v, variable: v };
  return { total, fixed: null, variable: null };
}

/** "8.4 LPA · 6.6 + 1.8" (or "8.4 LPA" without a split). */
export function ctcCaption(split: CtcSplit | null): string {
  if (!split) return "—";
  const head = `${formatLpa(split.total)} LPA`;
  return split.fixed == null || split.variable == null
    ? head
    : `${head} · ${formatLpa(split.fixed)} + ${formatLpa(split.variable)}`;
}

export interface OfferCounts {
  verified: number;
  pending: number;
  rejected: number;
  expired: number;
}

/** Bucket offers for the hero strip. Every offer lands in exactly one bucket. */
export function offerCounts(offers: Offer[]): OfferCounts {
  const c: OfferCounts = { verified: 0, pending: 0, rejected: 0, expired: 0 };
  for (const o of offers) {
    if (o.verification_status === "EXPIRED" || o.current_offer_status === "EXPIRED") c.expired++;
    else if (o.verification_status === "VERIFIED" || o.verification_status === "PARTIALLY_VERIFIED") c.verified++;
    else if (o.verification_status === "REJECTED" || o.verification_status === "DISPUTED") c.rejected++;
    else c.pending++;
  }
  return c;
}

/** One sentence for the hero, derived from real counts. */
export function heroSentence(total: number, counts: OfferCounts): string {
  if (total === 0)
    return "Upload an offer letter to start verifying it. Nothing is marked fake until the evidence says so.";
  const p = counts.pending;
  const lead =
    p === 0 ? "All your offers have a verification result." : `${p} offer${p === 1 ? " needs" : "s need"} review.`;
  return `${lead} Nothing is marked fake until the evidence says so.`;
}

export type StepState = "done" | "current" | "todo";
export interface StepperModel {
  steps: { label: string; state: StepState }[];
  /** Off-ramp states (Declined, Withdrawn, Expired) and whether the offer is in one. */
  offRamps: { label: string; active: boolean }[];
}

/** Offered -> Accepted -> Joined, from an offer's lifecycle status. */
export function stepperFor(status: LifecycleStatus): StepperModel {
  const order: Record<string, number> = { OFFERED: 1, AMENDED: 1, ACCEPTED: 2, JOINED: 3 };
  const reached = order[status] ?? 1;
  const offRamp = !(status in order);
  const steps = ["Offered", "Accepted", "Joined"].map((label, i) => {
    let state: StepState = i < reached ? "done" : "todo";
    if (!offRamp && i === reached) state = "current";
    return { label, state };
  });
  const offRamps = [
    { label: "Declined", active: status === "DECLINED" },
    { label: "Withdrawn", active: status === "WITHDRAWN" },
  ];
  if (status === "EXPIRED") offRamps.push({ label: "Expired", active: true });
  return { steps, offRamps };
}

export type CheckOutcome = "Passed" | "None found" | "Review" | "Failed" | "Pending";
const CHECK_PRIORITY = [
  "DOCUMENT_INTEGRITY",
  "ORGANIZATION_IDENTITY",
  "ISSUER_CONFIRMATION",
  "DUPLICATE",
  "CANDIDATE_MATCH",
  "OFFER_REFERENCE",
  "INCONSISTENCY",
];
/** Checks where a pass means "nothing suspicious found". */
const ABSENCE_CHECKS = new Set(["DUPLICATE", "INCONSISTENCY", "PROMPT_INJECTION", "ENTITY_FLAG"]);

/** Map a check result to plain words. */
export function checkOutcome(c: Pick<Check, "check_type" | "result">): CheckOutcome {
  if (c.result === "PASS") return ABSENCE_CHECKS.has(c.check_type) ? "None found" : "Passed";
  if (c.result === "FAIL") return "Failed";
  if (c.result === "WARN") return "Review";
  return "Pending";
}

/** The most important checks first (max `limit`), skipping informational ones. */
export function keyChecks(checks: Check[], limit = 5): Check[] {
  const rank = (t: string) => {
    const i = CHECK_PRIORITY.indexOf(t);
    return i === -1 ? CHECK_PRIORITY.length : i;
  };
  return checks
    .filter((c) => c.result !== "INFO" && c.check_type !== "AI_ADVISORY")
    .sort((a, b) => rank(a.check_type) - rank(b.check_type))
    .slice(0, limit);
}

export type ShareState = "shared" | "partial" | "none";
export interface SharedField {
  label: string;
  state: ShareState;
}

/** Grants that are ACTIVE and not past their expiry. */
export function activeGrants(consents: Consent[], now: number): Consent[] {
  return consents.filter((c) => c.status === "ACTIVE" && (!c.expires_at || new Date(c.expires_at).getTime() > now));
}

/** Which offer fields are visible to at least one recruiter under an active grant. */
export function sharedFields(active: Consent[]): SharedField[] {
  const has = (p: ConsentPermission) => active.some((c) => c.permissions.includes(p));
  const state = (...ps: ConsentPermission[]): ShareState => {
    const n = ps.filter(has).length;
    return n === ps.length ? "shared" : n > 0 ? "partial" : "none";
  };
  return [
    { label: "Company and role", state: state("VIEW_COMPANY", "VIEW_ROLE") },
    { label: "Total CTC", state: state("VIEW_COMPENSATION") },
    { label: "Fixed and variable split", state: state("VIEW_COMPENSATION") },
    { label: "Offer status", state: state("VIEW_OFFER_STATUS") },
  ];
}

/** Notifications that deserve an amber dot (something to look at), by type. */
export function isWarningType(type: string): boolean {
  return /REVOKED|REJECT|NEEDS|DECISION|REPORT|DISPUT|EXPIR|REQUESTED|FLAG/.test(type);
}
