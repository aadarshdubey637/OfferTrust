"use client";

import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ShieldX } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { Logo } from "@/components/brand/logo";
import { ErrorState } from "@/components/shared/page";
import { LanguageToggle } from "@/components/shared/language-switch";
import { CopyButton } from "@/components/shared/widgets";
import { LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Skeleton } from "@/components/ui/misc";
import { ApiError } from "@/lib/api/client";
import { Employers } from "@/lib/api/endpoints";
import type { EmployerProfile } from "@/lib/api/types";
import { bucketLabel, buildEmbedSnippet } from "@/lib/employer";
import { formatDate } from "@/lib/format";
import { useT } from "@/lib/i18n/language-provider";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-line">
      <dt className="text-xs font-medium text-slate">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-ink">{value}</dd>
    </div>
  );
}

function ProfileView({ data }: { data: EmployerProfile }) {
  const t = useT().employer;
  const snippet = buildEmbedSnippet(data.profile_url, data.badge_url);
  return (
    <>
      <Eyebrow className="flex items-center gap-1.5">
        <BadgeCheck className="h-4 w-4 text-ok" aria-hidden="true" /> {t.eyebrow}
      </Eyebrow>
      <h1 className="mt-2 font-display text-4xl leading-tight text-ink">{data.display_name}</h1>
      {data.legal_name !== data.display_name && <p className="mt-1 text-slate">{data.legal_name}</p>}
      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label={t.domain} value={data.domain} />
        <Stat label={t.since} value={formatDate(data.verified_since)} />
        <Stat label={t.validUntil} value={data.valid_until ? formatDate(data.valid_until) : t.noExpiry} />
        <Stat label={t.offersIssued} value={bucketLabel(data.offers_issued_bucket, t)} />
        <Stat label={t.verifiedOffers} value={bucketLabel(data.verified_offers_bucket, t)} />
      </dl>
      <p className="mt-2 text-xs text-slate">{t.statsNote}</p>

      <Card className="mt-8">
        <CardBody>
          <h2 className="text-base font-semibold text-ink">{t.meaningTitle}</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate">
            {t.meaning.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </CardBody>
      </Card>

      {snippet && (
        <Card className="mt-6">
          <CardBody>
            <h2 className="text-base font-semibold text-ink">{t.badgeTitle}</h2>
            <p className="mt-1 text-sm text-slate">{t.badgeIntro}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG served by our API; next/image adds nothing here */}
            <img
              src={Employers.badgePreviewUrl(data.domain)}
              alt="Verified employer on OfferTrust"
              height={28}
              className="mt-4 h-7 w-auto"
            />
            <label htmlFor="embed-snippet" className="mt-4 block text-xs font-semibold text-slate">
              {t.snippetLabel}
            </label>
            <textarea
              id="embed-snippet"
              readOnly
              value={snippet}
              rows={3}
              className="mt-1 w-full resize-none rounded-lg border border-line bg-surface-subtle p-3 font-mono text-xs text-ink"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="mt-2 flex justify-end">
              <CopyButton value={snippet} label={t.copy} />
            </div>
          </CardBody>
        </Card>
      )}
    </>
  );
}

function NotFoundState() {
  const t = useT().employer;
  return (
    <Card>
      <CardBody className="py-12 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted text-slate">
          <ShieldX className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-ink">{t.notFoundTitle}</h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate">{t.notFoundBody}</p>
        <Link href="/verify" className={`mt-5 ${LinkButtonClass("outline", "sm")}`}>
          {t.checkCredential}
        </Link>
      </CardBody>
    </Card>
  );
}

/** Public Trust Profile of a verified employer (no login). Unknown or unverified domains get one neutral state. */
export default function EmployerProfilePage({ params }: { params: Promise<{ domain: string }> }) {
  const { domain: raw } = use(params);
  const domain = decodeURIComponent(raw).toLowerCase();
  const t = useT().employer;
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["public-employer", domain],
    queryFn: () => Employers.publicProfile(domain),
    retry: false,
  });
  const notFound = error instanceof ApiError && (error.status === 404 || error.status === 422);
  return (
    <div className="bg-canvas min-h-screen">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" aria-label={t.home}>
            <Logo serif />
          </Link>
          <LanguageToggle />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10" aria-busy={isLoading}>
        {isLoading && (
          <div role="status" aria-label={t.loading}>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mt-3 h-10 w-72" />
            <Skeleton className="mt-6 h-40 w-full rounded-2xl" />
          </div>
        )}
        {notFound && <NotFoundState />}
        {error && !notFound && (
          <Card>
            <ErrorState error={error} onRetry={() => refetch()} />
          </Card>
        )}
        {data && <ProfileView data={data} />}
      </main>
    </div>
  );
}
