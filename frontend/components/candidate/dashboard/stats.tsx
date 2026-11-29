import { ChevronRight, Clock, FileText, KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { CountUp } from "@/components/shared/interactive";
import { Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

function StatLink({
  href,
  label,
  value,
  icon,
  tone,
  loading,
}: {
  href: string;
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: string;
  loading: boolean;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-card border border-line bg-white p-5 hover:border-line-strong"
      aria-label={`${label}: ${value}. Open`}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate">{label}</p>
        <span className={cn("grid h-9 w-9 place-items-center rounded-lg", tone)} aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-16" />
      ) : (
        <p className="tabular mt-2 text-[32px] font-semibold leading-none text-ink">
          <CountUp value={value} />
        </p>
      )}
      <p className="mt-2 flex items-center gap-1 text-xs text-slate group-hover:text-ink">
        View <ChevronRight className="h-3 w-3" />
      </p>
    </Link>
  );
}

/** Row of four linked stat tiles summarising the candidate's offers and grants. */
export function DashboardStats({
  total,
  verified,
  pending,
  activeGrants,
  offersLoading,
  consentsLoading,
}: {
  total: number;
  verified: number;
  pending: number;
  activeGrants: number;
  offersLoading: boolean;
  consentsLoading: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatLink
        href="/candidate/offers"
        label="Total offers"
        value={total}
        loading={offersLoading}
        icon={<FileText className="h-5 w-5" />}
        tone="bg-info-soft text-info"
      />
      <StatLink
        href="/candidate/offers?verification=VERIFIED"
        label="Verified offers"
        value={verified}
        loading={offersLoading}
        icon={<ShieldCheck className="h-5 w-5" />}
        tone="bg-ok-soft text-ok"
      />
      <StatLink
        href="/candidate/offers?verification=PENDING"
        label="Pending verification"
        value={pending}
        loading={offersLoading}
        icon={<Clock className="h-5 w-5" />}
        tone="bg-warn-soft text-warn-ink"
      />
      <StatLink
        href="/candidate/consent"
        label="Active access grants"
        value={activeGrants}
        loading={consentsLoading}
        icon={<KeyRound className="h-5 w-5" />}
        tone="bg-info-soft text-info"
      />
    </div>
  );
}
