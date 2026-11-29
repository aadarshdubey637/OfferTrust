"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Gavel } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Pill, Table, Td, Th } from "@/components/ui/misc";
import { Admin } from "@/lib/api/endpoints";
import type { Appeal } from "@/lib/api/types";
import { formatDate, titleCase } from "@/lib/format";
import { useAction, useAppeals } from "@/lib/hooks/queries";

export default function AppealsQueue() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("SUBMITTED");
  const [sel, setSel] = useState<Appeal | null>(null);
  const [outcome, setOutcome] = useState("OVERTURNED");
  const [reason, setReason] = useState("");
  const { data, isLoading, error, refetch } = useAppeals({ limit: 10, offset, status });
  const decide = useAction(() => Admin.decideAppeal(sel!.id, { outcome, reason }), {
    success: "Appeal decided",
    onSuccess: () => {
      setSel(null);
      setReason("");
      qc.invalidateQueries({ queryKey: ["appeals"] });
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["flags"] });
    },
  });
  return (
    <>
      <PageHeader
        title="Appeals"
        subtitle="Affected parties can contest a decision. The original decision-maker cannot review the appeal."
      />
      <Card>
        <CardHeader eyebrow="Due process" title="Submitted appeals" className="border-b border-line" />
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
            <option value="SUBMITTED">Pending</option>
            <option value="UPHELD">Upheld</option>
            <option value="OVERTURNED">Overturned</option>
            <option value="">All</option>
          </Select>
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState icon={<Gavel className="h-6 w-6" />} title="No appeals" message="Appeals will appear here." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Filed</Th>
                  <Th>Grounds</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data!.items.map((a) => (
                  <tr key={a.id}>
                    <Td className="whitespace-nowrap text-slate">{formatDate(a.created_at)}</Td>
                    <Td className="max-w-md">
                      <p className="line-clamp-2 text-[13px] text-ink">{a.grounds}</p>
                    </Td>
                    <Td>
                      <Pill tone={a.status === "OVERTURNED" ? "ok" : a.status === "UPHELD" ? "bad" : "warn"}>
                        {titleCase(a.status)}
                      </Pill>
                    </Td>
                    <Td>
                      <div className="flex gap-2">
                        <Link href={`/admin/investigations/${a.case_id}`} className="text-sm font-medium text-brand">
                          Case
                        </Link>
                        {a.status === "SUBMITTED" && (
                          <Button size="sm" onClick={() => setSel(a)}>
                            Decide
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>
      <Dialog
        open={!!sel}
        onClose={() => setSel(null)}
        title="Decide appeal"
        description="Overturning deactivates related restricted records and sends the offer back for review. History is preserved."
      >
        <div className="space-y-4">
          <p className="rounded-lg bg-muted p-3 text-sm text-ink">{sel?.grounds}</p>
          <Field label="Outcome">
            <Select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
              <option value="OVERTURNED">Overturn the decision</option>
              <option value="UPHELD">Uphold the decision</option>
            </Select>
          </Field>
          <Field
            label="Reason (recorded)"
            required
            error={reason.length > 0 && reason.length < 20 ? "At least 20 characters" : undefined}
          >
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={3000} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSel(null)}>
              Cancel
            </Button>
            <Button disabled={reason.length < 20} loading={decide.isPending} onClick={() => decide.mutate(undefined)}>
              Record decision
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
