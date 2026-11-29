"use client";

import { FileSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Mono, Pill, Table, Td, Th } from "@/components/ui/misc";
import { formatDate, titleCase } from "@/lib/format";
import { useCases } from "@/lib/hooks/queries";

const TONE = { OPEN: "warn", DECIDED: "brand", APPEALED: "bad", CLOSED: "neutral" } as const;

export default function Investigations() {
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const { data, isLoading, error, refetch } = useCases({ limit: 10, offset, status });
  return (
    <>
      <PageHeader title="Investigations" subtitle="Case files with evidence, timeline, decisions and appeals." />
      <Card>
        <CardHeader eyebrow="Case files" title="Cases" className="border-b border-line" />
        <div className="border-b border-line p-4">
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
            aria-label="Filter by status"
            className="w-auto min-w-40"
          >
            <option value="">All cases</option>
            {Object.keys(TONE).map((s) => (
              <option key={s} value={s}>
                {titleCase(s)}
              </option>
            ))}
          </Select>
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<FileSearch className="h-6 w-6" />}
            title="No investigations"
            message="Open a case from a fraud report to begin."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Case</Th>
                  <Th>Opened</Th>
                  <Th>Status</Th>
                  <Th>Closed</Th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-subtle">
                    <Td>
                      <Link href={`/admin/investigations/${c.id}`} className="font-medium text-brand hover:underline">
                        <Mono>{c.case_number}</Mono>
                      </Link>
                    </Td>
                    <Td className="text-slate">{formatDate(c.created_at)}</Td>
                    <Td>
                      <Pill tone={TONE[c.status]}>{titleCase(c.status)}</Pill>
                    </Td>
                    <Td className="text-slate">{formatDate(c.closed_at)}</Td>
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
