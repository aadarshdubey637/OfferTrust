"use client";

import { Building2, MapPin, Search, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Pill } from "@/components/ui/misc";
import { formatMoney } from "@/lib/format";
import { useDirectory } from "@/lib/hooks/queries";

export function DirectoryView({ title, subtitle }: { title: string; subtitle: string }) {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setDq(q);
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]); // debounced search
  const { data, isLoading, error, refetch, isFetching } = useDirectory({ q: dq, limit: 12, offset });

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <Card>
        <div className="border-b border-line p-4">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
              aria-hidden="true"
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by company or role"
              aria-label="Search the directory"
              className="pl-9"
            />
          </div>
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title={dq ? "No verified offers match your search" : "No verified offers to show yet"}
            message={
              dq
                ? "Try a different company or role."
                : "Roles appear here once several offers for them have been verified. Small groups are hidden to protect individuals."
            }
          />
        ) : (
          <>
            <ul className={`grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3 ${isFetching ? "opacity-70" : ""}`}>
              {data!.items.map((e) => (
                <li
                  key={`${e.organization_id}-${e.role}`}
                  className="flex flex-col rounded-card border border-line bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-ink">{e.role}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate">
                        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{e.company}</span>
                      </p>
                    </div>
                    <Pill tone="ok" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                      Verified
                    </Pill>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate">Verified offers</dt>
                      <dd className="tabular font-semibold text-ink">{e.verified_offers}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate">Latest verification</dt>
                      <dd className="tabular font-semibold text-ink">{e.latest_verified}</dd>
                    </div>
                  </dl>
                  {e.locations.length > 0 && (
                    <p className="mt-3 flex items-center gap-1.5 text-sm text-slate">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {e.locations.join(" · ")}
                    </p>
                  )}
                  <div className="mt-4 border-t border-line pt-3">
                    {e.compensation ? (
                      <>
                        <p className="text-xs text-slate">
                          Annual CTC range · {e.compensation.sample_size} verified offers
                        </p>
                        <p className="tabular mt-0.5 text-sm font-semibold text-ink">
                          {formatMoney(e.compensation.p25, e.compensation.currency)} –{" "}
                          {formatMoney(e.compensation.p75, e.compensation.currency)}
                        </p>
                        <p className="text-xs text-slate">
                          Median {formatMoney(e.compensation.median, e.compensation.currency)}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate">
                        Compensation range hidden until at least 5 offers can be grouped.
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
            <p className="border-t border-line px-5 py-3 text-xs text-slate">{data!.privacy_note}</p>
          </>
        )}
      </Card>
    </>
  );
}
