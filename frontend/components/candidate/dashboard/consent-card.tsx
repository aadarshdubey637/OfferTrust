import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/dashboard/section-card";
import { ShareIndicator } from "@/components/dashboard/share-indicator";
import { ConsentRow } from "@/components/shared/interactive";
import { Skeleton } from "@/components/ui/misc";
import type { Consent } from "@/lib/api/types";
import { sharedFields } from "@/lib/candidate-dashboard";
import { useAppT } from "@/lib/i18n/language-provider";

/**
 * "Who can see what": read-only indicators of which offer fields are visible under any active grant,
 * plus any pending recruiter requests (approve and deny open the existing dialogs).
 */
export function ConsentCard({
  loading,
  error,
  onRetry,
  active,
  requested,
  onApprove,
  onReject,
  onRevoke,
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  active: Consent[];
  requested: Consent[];
  onApprove: (c: Consent) => void;
  onReject: (c: Consent) => void;
  onRevoke: (c: Consent) => void;
}) {
  const t = useAppT().candidate.consent;
  const fields: Readonly<Record<string, string>> = t.fields;
  return (
    <div id="consent-section" className="h-full scroll-mt-24">
      <SectionCard
        eyebrow={t.eyebrow}
        title={t.title}
        className="h-full"
        loading={loading}
        skeleton={<Skeleton className="mx-6 mb-6 h-40" />}
        error={error}
        onRetry={onRetry}
        action={!loading && <span className="text-sm text-slate">{t.grants(active.length)}</span>}
      >
        <ul className="divide-y divide-line" aria-label="Fields shared under active grants">
          {sharedFields(active).map((f) => (
            <li key={f.label} className="flex items-center justify-between gap-4 py-3 first:pt-0">
              <span className="text-sm text-ink">{fields[f.label] ?? f.label}</span>
              <ShareIndicator state={f.state} />
            </li>
          ))}
        </ul>
        {requested.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-warn-line">
            <p className="border-b border-warn-line bg-warn-soft px-4 py-2 text-xs font-semibold text-warn-ink">
              {t.waiting(requested.length)}
            </p>
            <ul className="divide-y divide-line">
              {requested.slice(0, 3).map((c) => (
                <ConsentRow key={c.id} c={c} onApprove={onApprove} onReject={onReject} onRevoke={onRevoke} />
              ))}
            </ul>
          </div>
        )}
        <Link
          href="/candidate/consent"
          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand"
        >
          {t.manage} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </SectionCard>
    </div>
  );
}
