"use client";

import { ClipboardList } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Card } from "@/components/ui/card";
import { Mono, Pill, Table, Td, Th } from "@/components/ui/misc";
import { formatDateTime, titleCase } from "@/lib/format";
import { useVerificationRequests } from "@/lib/hooks/queries";

export default function RequestsPage() {
  const [offset, setOffset] = useState(0);
  const { data, isLoading, error, refetch } = useVerificationRequests({ limit: 15, offset });
  return (
    <>
      <PageHeader
        title="Verification history"
        subtitle="Every verification you've requested. Candidates can see these requests too."
      />
      <Card>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No verification requests yet"
            message="Requests you run appear here with what was granted and what was withheld."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Credential</Th>
                  <Th>Purpose</Th>
                  <Th>Granted</Th>
                  <Th>Withheld</Th>
                  <Th>Outcome</Th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((r) => (
                  <tr key={r.id}>
                    <Td className="whitespace-nowrap text-slate">{formatDateTime(r.created_at)}</Td>
                    <Td>
                      <Mono>{r.credential_ref}</Mono>
                    </Td>
                    <Td>{titleCase(r.context)}</Td>
                    <Td className="text-[13px]">{r.granted_claims.map(titleCase).join(", ") || "—"}</Td>
                    <Td className="text-[13px] text-slate">
                      {Object.keys(r.denied_claims).map(titleCase).join(", ") || "—"}
                    </Td>
                    <Td>
                      <Pill tone={r.outcome === "OK" ? "ok" : r.outcome === "NOT_FOUND" ? "neutral" : "warn"}>
                        {titleCase(r.outcome)}
                      </Pill>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>
    </>
  );
}
