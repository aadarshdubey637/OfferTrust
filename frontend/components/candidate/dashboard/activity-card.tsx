"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/dashboard/section-card";
import { Skeleton } from "@/components/ui/misc";
import { isWarningType } from "@/lib/candidate-dashboard";
import { timeAgo } from "@/lib/format";
import { useNotifications } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { useAppT } from "@/lib/i18n/language-provider";

/** "Recent activity": the latest notifications, amber dot for things to look at, green otherwise. */
export function ActivityCard() {
  const t = useAppT().candidate.activity;
  const notes = useNotifications({ limit: 5 });
  const items = notes.data?.items ?? [];
  return (
    <SectionCard
      eyebrow={t.eyebrow}
      title={t.title}
      className="h-full"
      loading={notes.isLoading}
      skeleton={<Skeleton className="mx-6 mb-6 h-40" />}
      error={notes.error}
      onRetry={() => notes.refetch()}
    >
      {items.length === 0 ? (
        <p className="text-sm text-slate">{t.none}</p>
      ) : (
        <ol className="divide-y divide-line">
          {items.map((n) => {
            const warn = isWarningType(n.type);
            return (
              <li key={n.id} className="flex items-start gap-3 py-3 first:pt-0">
                <span
                  className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", warn ? "bg-warn" : "bg-ok")}
                  aria-hidden="true"
                />
                <p className="min-w-0 flex-1 text-sm text-ink">
                  {n.title}
                  {warn && <span className="sr-only"> (needs attention)</span>}
                </p>
                <time dateTime={n.created_at} className="shrink-0 text-xs text-slate">
                  {timeAgo(n.created_at)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
      <Link href="/candidate/reports" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand">
        {t.report} <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </SectionCard>
  );
}
