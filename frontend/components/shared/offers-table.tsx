"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState, ErrorState, Pagination, TableSkeleton } from "@/components/shared/page";
import { LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { Mono, Table, Td, Th } from "@/components/ui/misc";
import { formatDate } from "@/lib/format";
import { useOffers } from "@/lib/hooks/queries";

const LIFECYCLE = ["OFFERED", "ACCEPTED", "DECLINED", "WITHDRAWN", "JOINED", "AMENDED", "EXPIRED"];
const VERIF = [
  "PENDING",
  "PROCESSING",
  "NEEDS_REVIEW",
  "ISSUER_CONFIRMATION_PENDING",
  "EVIDENCE_REVIEW",
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "REJECTED",
  "DISPUTED",
  "UNCONFIRMED",
];
const label = (s: string) =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());

export function OffersTable({
  basePath,
  initialQuery = "",
  initialVerification = "",
  variant,
  empty,
}: {
  basePath: string;
  initialQuery?: string;
  initialVerification?: string;
  variant: "candidate" | "company";
  empty: React.ReactNode;
}) {
  const [q, setQ] = useState(initialQuery);
  const [dq, setDq] = useState(initialQuery);
  const [status, setStatus] = useState("");
  const [verification, setVerification] = useState(initialVerification);
  const [sort, setSort] = useState("-created_at");
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setDq(q);
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]); // debounced search
  const { data, isLoading, error, refetch, isFetching } = useOffers({
    limit: 10,
    offset,
    q: dq,
    status,
    verification_status: verification,
    sort,
  });

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
            aria-hidden="true"
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search role or OfferTrust ID"
            aria-label="Search offers"
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setOffset(0);
          }}
          aria-label="Filter by offer status"
          className="w-auto min-w-40"
        >
          <option value="">All offer statuses</option>
          {LIFECYCLE.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Select
          value={verification}
          onChange={(e) => {
            setVerification(e.target.value);
            setOffset(0);
          }}
          aria-label="Filter by verification"
          className="w-auto min-w-44"
        >
          <option value="">All verification states</option>
          {VERIF.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="w-auto min-w-36">
          <option value="-created_at">Newest first</option>
          <option value="created_at">Oldest first</option>
          <option value="job_title">Role A–Z</option>
        </Select>
      </div>
      {isLoading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={() => refetch()} compact />
      ) : data!.items.length === 0 ? (
        dq || status || verification ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No offers match these filters"
            message="Try clearing the search or filters."
          />
        ) : (
          <>{empty}</>
        )
      ) : (
        <>
          <Table className={isFetching ? "opacity-70 transition-opacity" : ""}>
            <thead>
              <tr>
                <Th>{variant === "company" ? "Candidate" : "Company"}</Th>
                <Th>Role</Th>
                <Th>Offer ID</Th>
                <Th>{variant === "company" ? "Issued" : "Date"}</Th>
                <Th>Status</Th>
                <Th>Verification</Th>
              </tr>
            </thead>
            <tbody>
              {data!.items.map((o) => (
                <tr key={o.id} className="hover:bg-[#FAFBFC]">
                  <Td className="font-medium text-navy">
                    {variant === "company"
                      ? (o.candidate_name ?? "Candidate")
                      : (o.organization_name ?? o.claimed_company_name ?? "—")}
                  </Td>
                  <Td>
                    <Link href={`${basePath}/${o.id}`} className="font-medium text-brand hover:underline">
                      {o.job_title}
                    </Link>
                  </Td>
                  <Td>
                    <Mono>{o.offertrust_id}</Mono>
                  </Td>
                  <Td className="whitespace-nowrap text-slate">{formatDate(o.issue_date ?? o.created_at)}</Td>
                  <Td>
                    <LifecycleBadge status={o.current_offer_status} />
                  </Td>
                  <Td>
                    <VerificationBadge status={o.verification_status} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
        </>
      )}
    </Card>
  );
}
