"use client";

import { KeyRound, Lock } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { ConsentBadge } from "@/components/shared/status";
import { CompensationBreakdown, PermissionList } from "@/components/shared/widgets";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Mono } from "@/components/ui/misc";
import { formatDate } from "@/lib/format";
import { useAuthorizedClaims, useHrRequests } from "@/lib/hooks/queries";
import type { Compensation } from "@/lib/api/types";

export default function HrConsentPage() {
  const [offset, setOffset] = useState(0);
  const reqs = useHrRequests({ limit: 10, offset });
  const auth = useAuthorizedClaims();
  return (
    <>
      <PageHeader
        title="Consent & authorized data"
        subtitle="What candidates have allowed you to see. Access is evaluated live: if a candidate revokes it, it disappears here immediately."
      />
      <Card>
        <CardHeader
          eyebrow="Authorized data"
          title="Currently authorized"
          description="Each view of this data is logged for the candidate."
        />
        {auth.isLoading ? (
          <TableSkeleton rows={2} />
        ) : auth.error ? (
          <ErrorState error={auth.error} onRetry={() => auth.refetch()} compact />
        ) : auth.data!.length === 0 ? (
          <EmptyState
            icon={<Lock className="h-6 w-6" />}
            title="Nothing authorized yet"
            message="When a candidate approves a request, the permitted details appear here."
          />
        ) : (
          <div className="grid gap-4 p-5 lg:grid-cols-2">
            {auth.data!.map((a) => {
              const c = a.claims as Record<string, unknown>;
              return (
                <div key={a.offertrust_id} className="rounded-xl border border-line p-4">
                  <p className="flex items-center justify-between text-sm">
                    <Mono>{a.offertrust_id}</Mono>
                    <span className="text-xs text-slate">{a.granted_permissions.length} permission(s)</span>
                  </p>
                  <dl className="mt-3 space-y-1.5 text-sm">
                    {typeof c.company === "string" && (
                      <div className="flex justify-between">
                        <dt className="text-slate">Company</dt>
                        <dd className="font-medium text-navy">{c.company}</dd>
                      </div>
                    )}
                    {typeof c.job_title === "string" && (
                      <div className="flex justify-between">
                        <dt className="text-slate">Role</dt>
                        <dd className="font-medium text-navy">{c.job_title}</dd>
                      </div>
                    )}
                    {typeof c.lifecycle_status === "string" && (
                      <div className="flex justify-between">
                        <dt className="text-slate">Status</dt>
                        <dd className="font-medium text-navy">{c.lifecycle_status}</dd>
                      </div>
                    )}
                    {"issue_date" in c && (
                      <div className="flex justify-between">
                        <dt className="text-slate">Dates</dt>
                        <dd className="font-medium text-navy">
                          {formatDate(c.issue_date as string)} → {formatDate(c.joining_date as string)}
                        </dd>
                      </div>
                    )}
                    {c.offer_exists === true && (
                      <div className="flex justify-between">
                        <dt className="text-slate">Offer</dt>
                        <dd className="font-medium text-navy">Exists</dd>
                      </div>
                    )}
                  </dl>
                  {"compensation" in c && (
                    <div className="mt-4 border-t border-line pt-4">
                      <CompensationBreakdown comp={c.compensation as Compensation | null} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader eyebrow="Consent" title="My consent requests" />
        {reqs.isLoading ? (
          <TableSkeleton rows={3} />
        ) : reqs.error ? (
          <ErrorState error={reqs.error} onRetry={() => reqs.refetch()} compact />
        ) : reqs.data!.items.length === 0 ? (
          <EmptyState
            icon={<KeyRound className="h-6 w-6" />}
            title="No consent requests"
            message="Request consent from the verification workspace or the candidate check page."
          />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {reqs.data!.items.map((c) => (
                <li key={c.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ConsentBadge status={c.status} perspective="hr" />
                    <span className="text-xs text-slate">
                      {c.scope === "ALL_OFFERS" ? "All offers" : "Single offer"} · {formatDate(c.requested_at)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink">{c.purpose}</p>
                  <div className="mt-2">
                    <PermissionList permissions={c.permissions} />
                  </div>
                </li>
              ))}
            </ul>
            <Pagination
              total={reqs.data!.total}
              limit={reqs.data!.limit}
              offset={reqs.data!.offset}
              onChange={setOffset}
            />
          </>
        )}
        <CardBody className="border-t border-line text-xs text-slate">
          Consent is bound to you personally, for a stated purpose, and expires automatically.
        </CardBody>
      </Card>
    </>
  );
}
