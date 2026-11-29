"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, ShieldX } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { Logo } from "@/components/brand/logo";
import { Eyebrow } from "@/components/ui/eyebrow";
import { ErrorState } from "@/components/shared/page";
import { CopyButton, CredentialCard } from "@/components/shared/widgets";
import { Card, CardBody } from "@/components/ui/card";
import { LinkButtonClass } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { ApiError } from "@/lib/api/client";
import { Credentials } from "@/lib/api/endpoints";
import { formatDateTime } from "@/lib/format";

export default function PublicVerifyPage({ params }: { params: Promise<{ credentialId: string }> }) {
  const { credentialId } = use(params);
  const id = decodeURIComponent(credentialId);
  const { data, error, isLoading, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["public-credential", id],
    queryFn: () => Credentials.publicGet(id),
    retry: false,
  });
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div className="bg-canvas min-h-screen">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" aria-label="OfferTrust home">
            <Logo serif />
          </Link>
          <Link href="/verify" className={LinkButtonClass("outline", "sm")}>
            Check another
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-10">
        <Eyebrow>Public verification</Eyebrow>
        <h1 className="mt-2 font-display text-3xl leading-tight text-ink">Credential verification</h1>
        <p className="mt-1 font-mono text-sm text-slate">{id}</p>
        <div className="mt-6">
          {isLoading && <Skeleton className="h-80 w-full rounded-2xl" />}
          {notFound && (
            <Card>
              <CardBody className="py-12 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted text-slate">
                  <ShieldX className="h-7 w-7" />
                </span>
                <h2 className="mt-4 text-lg font-semibold text-ink">No credential found</h2>
                <p className="mx-auto mt-1 max-w-sm text-sm text-slate">
                  We have no record of this credential ID. Check for typos. This does not by itself indicate fraud.
                </p>
              </CardBody>
            </Card>
          )}
          {error && !notFound && (
            <Card>
              <ErrorState error={error} onRetry={() => refetch()} />
            </Card>
          )}
          {data && (
            <>
              <div
                className={`mb-4 flex items-start gap-3 rounded-xl border p-4 ${data.valid ? "border-ok-line bg-ok-soft" : "border-bad-line-soft bg-bad-soft"}`}
                role="status"
              >
                {data.valid ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-ok" />
                ) : (
                  <ShieldX className="mt-0.5 h-5 w-5 text-bad" />
                )}
                <div>
                  <p className="font-semibold text-ink">
                    {data.valid ? "This credential is currently valid" : "This credential is not currently valid"}
                  </p>
                  <p className="text-sm text-slate">
                    {data.valid
                      ? "The signature, issuer standing, offer status and integrity all check out."
                      : `Reason: credential ${data.credential_status.toLowerCase()}, offer ${data.offer_validity.toLowerCase().replace(/_/g, " ")}, integrity ${data.integrity_state.toLowerCase().replace(/_/g, " ")}.`}
                  </p>
                </div>
              </div>
              <CredentialCard cred={data} />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Verification performed at{" "}
                  {formatDateTime(new Date(dataUpdatedAt).toISOString())}
                </span>
                <CopyButton value={data.credential_id} label="Copy credential ID" />
              </div>
              <p className="mt-4 rounded-lg bg-white p-3 text-xs text-slate ring-1 ring-line">
                Verification results reflect the information available at the time of checking. {data.disclaimer}
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
