"use client";

import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, WifiOff } from "lucide-react";
import { EmptyArt } from "@/components/illustrations";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { ApiError } from "@/lib/api/client";
import { useAppT } from "@/lib/i18n/language-provider";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumbs,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  return (
    <div className="mb-6">
      {breadcrumbs && (
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[13px] text-slate">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {b.href ? (
                <Link href={b.href} className="hover:text-brand">
                  {b.label}
                </Link>
              ) : (
                <span className="text-ink">{b.label}</span>
              )}
              {i < breadcrumbs.length - 1 && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight text-ink sm:text-[38px]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-base text-slate">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  loading,
  hint,
  tone = "brand",
}: {
  label: string;
  value?: number | string;
  icon: React.ReactNode;
  loading?: boolean;
  hint?: string;
  tone?: "brand" | "ok" | "warn" | "bad";
}) {
  const tones = {
    brand: "bg-info-soft text-info",
    ok: "bg-ok-soft text-ok",
    warn: "bg-warn-soft text-warn-ink",
    bad: "bg-bad-soft text-bad",
  };
  return (
    <Card className="h-full p-6">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-eyebrow">{label}</p>
        <span className={cn("grid h-9 w-9 place-items-center rounded-lg", tones[tone])} aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-16" />
      ) : (
        <p className="tabular mt-2 font-display text-[34px] leading-none text-ink">{value ?? "—"}</p>
      )}
      {hint && <p className="mt-2 text-xs text-slate">{hint}</p>}
    </Card>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <EmptyArt className="mb-3 h-28 w-40" />
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {message && <p className="mt-1 max-w-sm text-sm text-slate">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const t = useAppT().common;
  const e = error instanceof ApiError ? error : null;
  const offline = e?.status === 0 || e?.status === 503;
  const denied = e?.status === 403;
  const title = offline ? t.offlineTitle : denied ? t.deniedTitle : e?.status === 404 ? t.notFound : t.errorTitle;
  // backend error messages are shown as sent (never translated)
  const msg = offline ? t.offlineMsg : (e?.message ?? t.unexpected);
  return (
    <div className={cn("flex flex-col items-center text-center", compact ? "px-4 py-8" : "px-6 py-14")} role="alert">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-bad-soft text-bad">
        {offline ? <WifiOff className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
      </div>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-slate">{msg}</p>
      {e?.requestId && (
        <p className="mt-2 font-mono text-[11px] text-slate">
          {t.reference}: {e.requestId}
        </p>
      )}
      {onRetry && !denied && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" /> {t.retry}
        </Button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function Pagination({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
}) {
  const t = useAppT().common;
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[13px] text-slate">
      <span>{t.range(offset + 1, Math.min(offset + limit, total), total)}</span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span aria-live="polite">{t.page(page, pages)}</span>
        <Button
          variant="outline"
          size="sm"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
