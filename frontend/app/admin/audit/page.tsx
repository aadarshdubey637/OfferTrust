"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ScrollText, XCircle } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { Mono, Pill, Table, Td, Th } from "@/components/ui/misc";
import { Admin } from "@/lib/api/endpoints";
import { formatDateTime, titleCase } from "@/lib/format";

export default function AuditPage() {
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState("");
  const [verify, setVerify] = useState(false);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["audit", offset, action, verify],
    queryFn: () => Admin.audit({ limit: 20, offset, action: action || undefined, verify }),
  });
  return (
    <>
      <PageHeader
        title="Audit trail"
        subtitle="Append-only and hash-chained: each entry commits to the one before it, so tampering is detectable."
        actions={
          <Button variant="outline" loading={isFetching && verify} onClick={() => setVerify(true)}>
            Verify chain integrity
          </Button>
        }
      />
      {data?.chain && (
        <p
          role="status"
          className={`mb-4 flex items-center gap-2 rounded-xl p-3 text-sm font-medium ${data.chain.valid ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}
        >
          {data.chain.valid ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {data.chain.valid
            ? `Chain intact — ${data.chain.checked} entries verified.`
            : "Chain integrity check FAILED."}
        </p>
      )}
      <Card>
        <CardHeader eyebrow="Append-only" title="Entries" className="border-b border-line" />
        <div className="border-b border-line p-4">
          <Input
            value={action}
            onChange={(e) => {
              setAction(e.target.value.toUpperCase());
              setOffset(0);
            }}
            placeholder="Filter by exact action, e.g. CREDENTIAL_ISSUE"
            aria-label="Filter by action"
            className="max-w-sm font-mono text-[13px]"
          />
        </div>
        {isLoading ? (
          <TableSkeleton rows={8} />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState icon={<ScrollText className="h-6 w-6" />} title="No audit entries" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>When</Th>
                  <Th>Actor</Th>
                  <Th>Action</Th>
                  <Th>Resource</Th>
                  <Th>Outcome</Th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((a) => (
                  <tr key={a.id}>
                    <Td>
                      <Mono>{a.id}</Mono>
                    </Td>
                    <Td className="whitespace-nowrap text-slate">{formatDateTime(a.created_at)}</Td>
                    <Td className="text-[13px]">
                      {a.actor_role ? titleCase(a.actor_role) : "System"}
                      <span className="block font-mono text-[11px] text-slate">{a.actor_id?.slice(0, 8)}</span>
                    </Td>
                    <Td>
                      <Mono>{a.action}</Mono>
                    </Td>
                    <Td className="text-[13px] text-slate">
                      {a.resource_type}
                      <span className="block font-mono text-[11px]">{a.resource_id?.slice(0, 12)}</span>
                    </Td>
                    <Td>
                      <Pill tone={a.outcome === "SUCCESS" ? "ok" : "warn"}>{titleCase(a.outcome)}</Pill>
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
