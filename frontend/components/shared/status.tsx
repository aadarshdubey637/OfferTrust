import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Clock,
  FileSearch,
  HelpCircle,
  Hourglass,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Pill, type Tone } from "@/components/ui/misc";
import { titleCase } from "@/lib/format";
import type { AppDict } from "@/lib/i18n/app-en";
import { useAppT } from "@/lib/i18n/language-provider";

interface Def {
  label: string;
  tone: Tone;
  icon: React.ReactNode;
  hint: string;
}
const ic = "h-3.5 w-3.5";

// Neutral wording on purpose: "unverified" is never presented as "fake".
export const VERIFICATION: Record<string, Def> = {
  VERIFIED: {
    label: "Verified",
    tone: "ok",
    icon: <ShieldCheck className={ic} />,
    hint: "Confirmed by an authorized issuer and passed the required verification checks.",
  },
  PARTIALLY_VERIFIED: {
    label: "Partially verified",
    tone: "warn",
    icon: <BadgeCheck className={ic} />,
    hint: "Some checks passed, but the offer is not fully verified.",
  },
  PENDING: {
    label: "Pending verification",
    tone: "warn",
    icon: <Clock className={ic} />,
    hint: "Verification is still in progress.",
  },
  PROCESSING: {
    label: "Processing",
    tone: "info",
    icon: <Loader2 className={`${ic} animate-spin`} />,
    hint: "The document is being processed.",
  },
  ISSUER_CONFIRMATION_PENDING: {
    label: "Awaiting issuer",
    tone: "warn",
    icon: <Hourglass className={ic} />,
    hint: "Waiting for the issuing organization to confirm this offer.",
  },
  NEEDS_REVIEW: {
    label: "Needs review",
    tone: "warn",
    icon: <FileSearch className={ic} />,
    hint: "Additional evidence is required before a verification decision can be made.",
  },
  EVIDENCE_REVIEW: {
    label: "Evidence review",
    tone: "warn",
    icon: <FileSearch className={ic} />,
    hint: "A reviewer is examining the evidence.",
  },
  UNCONFIRMED: {
    label: "Unconfirmed",
    tone: "neutral",
    icon: <HelpCircle className={ic} />,
    hint: "The available evidence is insufficient to confirm authenticity.",
  },
  REJECTED: {
    label: "Rejected",
    tone: "bad",
    icon: <XCircle className={ic} />,
    hint: "The issuer denied this offer, or a reviewer rejected it after investigation.",
  },
  DISPUTED: {
    label: "Disputed",
    tone: "bad",
    icon: <ShieldAlert className={ic} />,
    hint: "This offer is under dispute and being reviewed.",
  },
  EXPIRED: {
    label: "Expired",
    tone: "warn",
    icon: <Clock className={ic} />,
    hint: "This verification or credential has expired.",
  },
  REVOKED: {
    label: "Revoked",
    tone: "neutral",
    icon: <Ban className={ic} />,
    hint: "The credential was revoked and is no longer valid.",
  },
  TAMPERED: {
    label: "Tampered",
    tone: "bad",
    icon: <ShieldAlert className={ic} />,
    hint: "The record or document no longer matches what was signed.",
  },
  SIGNATURE_INVALID: {
    label: "Signature invalid",
    tone: "bad",
    icon: <ShieldAlert className={ic} />,
    hint: "The credential signature could not be verified.",
  },
};
export const LIFECYCLE: Record<string, Def> = {
  OFFERED: { label: "Offered", tone: "info", icon: <Clock className={ic} />, hint: "The offer has been made." },
  ACCEPTED: {
    label: "Accepted",
    tone: "ok",
    icon: <CheckCircle2 className={ic} />,
    hint: "The candidate accepted the offer.",
  },
  DECLINED: {
    label: "Declined",
    tone: "neutral",
    icon: <XCircle className={ic} />,
    hint: "The candidate declined the offer.",
  },
  WITHDRAWN: { label: "Withdrawn", tone: "bad", icon: <Ban className={ic} />, hint: "The issuer withdrew the offer." },
  JOINED: {
    label: "Joined",
    tone: "ok",
    icon: <BadgeCheck className={ic} />,
    hint: "The candidate joined the organization.",
  },
  AMENDED: {
    label: "Amended",
    tone: "warn",
    icon: <FileSearch className={ic} />,
    hint: "The offer was amended; a new version applies.",
  },
  EXPIRED: { label: "Expired", tone: "neutral", icon: <Clock className={ic} />, hint: "The offer expired." },
};
export const ORG: Record<string, Def> = {
  VERIFIED: {
    label: "Verified organization",
    tone: "ok",
    icon: <ShieldCheck className={ic} />,
    hint: "Identity reviewed and approved by OfferTrust.",
  },
  PENDING: { label: "Verification pending", tone: "warn", icon: <Clock className={ic} />, hint: "Awaiting review." },
  UNVERIFIED: {
    label: "Not verified",
    tone: "neutral",
    icon: <HelpCircle className={ic} />,
    hint: "Verification has not been requested yet.",
  },
  REJECTED: { label: "Rejected", tone: "bad", icon: <XCircle className={ic} />, hint: "Verification was rejected." },
  SUSPENDED: { label: "Suspended", tone: "bad", icon: <Ban className={ic} />, hint: "Verification is suspended." },
  EXPIRED: {
    label: "Verification expired",
    tone: "warn",
    icon: <Clock className={ic} />,
    hint: "Needs re-verification.",
  },
};
export const CONSENT: Record<string, Def> = {
  REQUESTED: { label: "Awaiting your decision", tone: "warn", icon: <Clock className={ic} />, hint: "" },
  ACTIVE: { label: "Active", tone: "ok", icon: <CheckCircle2 className={ic} />, hint: "" },
  REJECTED: { label: "Declined", tone: "neutral", icon: <XCircle className={ic} />, hint: "" },
  REVOKED: { label: "Revoked", tone: "bad", icon: <Ban className={ic} />, hint: "" },
  EXPIRED: { label: "Expired", tone: "neutral", icon: <Clock className={ic} />, hint: "" },
};

type StatusKind = keyof AppDict["status"];

/** Translated badge label for a known status code (unknown codes keep the title-cased fallback). */
export function useStatusLabel(kind: StatusKind) {
  const labels: Readonly<Record<string, string>> = useAppT().status[kind];
  return (value: string, fallback: string) => labels[value] ?? fallback;
}

function Badge({
  map,
  kind,
  value,
  fallbackIcon,
}: {
  map: Record<string, Def>;
  kind: StatusKind;
  value: string;
  fallbackIcon?: React.ReactNode;
}) {
  const label = useStatusLabel(kind);
  const d = map[value] ?? {
    label: titleCase(value),
    tone: "neutral" as Tone,
    icon: fallbackIcon ?? <AlertTriangle className={ic} />,
    hint: "",
  };
  return (
    <span title={d.hint || undefined}>
      <Pill tone={d.tone} icon={d.icon}>
        {label(value, d.label)}
      </Pill>
    </span>
  );
}
export const VerificationBadge = ({ status }: { status: string }) => (
  <Badge map={VERIFICATION} kind="verification" value={status} />
);
export const LifecycleBadge = ({ status }: { status: string }) => (
  <Badge map={LIFECYCLE} kind="lifecycle" value={status} />
);
export const OrgBadge = ({ status }: { status: string }) => <Badge map={ORG} kind="org" value={status} />;
const CONSENT_HR: Record<string, Def> = {
  ...CONSENT,
  REQUESTED: {
    label: "Awaiting candidate",
    tone: "warn",
    icon: <Clock className={ic} />,
    hint: "The candidate hasn't responded yet.",
  },
  ACTIVE: { label: "Authorized", tone: "ok", icon: <CheckCircle2 className={ic} />, hint: "" },
};
export const ConsentBadge = ({
  status,
  perspective = "candidate",
}: {
  status: string;
  perspective?: "candidate" | "hr";
}) =>
  perspective === "hr" ? (
    <Badge map={CONSENT_HR} kind="consentHr" value={status} />
  ) : (
    <Badge map={CONSENT} kind="consent" value={status} />
  );

export function verificationHint(s: string) {
  return VERIFICATION[s]?.hint ?? "";
}

const CHECK_TONE: Record<string, Tone> = {
  PASS: "ok",
  FAIL: "bad",
  WARN: "warn",
  PENDING: "warn",
  UNKNOWN: "neutral",
  INFO: "brand",
};
export function CheckResultBadge({ result }: { result: string }) {
  return <Pill tone={CHECK_TONE[result] ?? "neutral"}>{titleCase(result)}</Pill>;
}
