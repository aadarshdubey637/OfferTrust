"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ShieldQuestion } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Mono, Pill, Table, Td, Th } from "@/components/ui/misc";
import { Admin } from "@/lib/api/endpoints";
import type { Flag } from "@/lib/api/types";
import { formatDate, titleCase } from "@/lib/format";
import { useAction, useFlags, useSignals } from "@/lib/hooks/queries";

export default function RestrictedRecords() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [active, setActive] = useState("true");
  const [sel, setSel] = useState<Flag | null>(null);
  const [reason, setReason] = useState("");
  const flags = useFlags({ limit: 10, offset, active: active === "" ? undefined : active === "true" });
  const signals = useSignals({ status: "OPEN", limit: 10 });
  const renew = useAction(() => Admin.renewFlag(sel!.id, reason), {
    success: "Review recorded; next review scheduled",
    onSuccess: () => {
      setSel(null);
      setReason("");
      qc.invalidateQueries({ queryKey: ["flags"] });
    },
  });
  const review = useAction((v: { id: string; status: string }) => Admin.reviewSignal(v.id, v.status), {
    success: "Signal updated",
    onSuccess: () => qc.invalidateQueries({ queryKey: ["signals"] }),
  });
  return (
    <>
      <PageHeader
        title="Verified fraud records"
        subtitle="Restricted entity records created only by a human decision backed by cited evidence. They lapse unless periodically re-reviewed, and are never public."
      />
      <p className="mb-5 flex items-center gap-2 rounded-xl bg-muted p-3 text-[13px] text-slate">
        <ShieldQuestion className="h-4 w-4" /> Human review required. No automated score or AI output can create a
        record.
      </p>
      <Card>
        <CardHeader
          eyebrow="Restricted list"
          title="Records"
          action={
            <Select
              value={active}
              onChange={(e) => {
                setActive(e.target.value);
                setOffset(0);
              }}
              aria-label="Filter records"
              className="w-auto"
            >
              <option value="true">Active</option>
              <option value="false">Lifted / lapsed</option>
              <option value="">All</option>
            </Select>
          }
        />
        {flags.isLoading ? (
          <TableSkeleton />
        ) : flags.error ? (
          <ErrorState error={flags.error} onRetry={() => flags.refetch()} />
        ) : flags.data!.items.length === 0 ? (
          <EmptyState
            icon={<ShieldQuestion className="h-6 w-6" />}
            title="No restricted records"
            message="Records appear after a verified-issue decision."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Entity</Th>
                  <Th>Reference</Th>
                  <Th>Reason</Th>
                  <Th>Review due</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {flags.data!.items.map((f) => (
                  <tr key={f.id}>
                    <Td className="font-medium text-navy">{titleCase(f.entity_type)}</Td>
                    <Td>
                      <Mono>{f.entity_ref.slice(0, 14)}…</Mono>
                    </Td>
                    <Td className="max-w-xs">
                      <p className="line-clamp-2 text-[13px] text-slate">{f.reason}</p>
                    </Td>
                    <Td className="whitespace-nowrap text-slate">{formatDate(f.review_due_at)}</Td>
                    <Td>
                      <Pill tone={f.active ? "bad" : "neutral"}>{f.active ? "Active" : "Lifted"}</Pill>
                    </Td>
                    <Td>
                      <div className="flex gap-2">
                        <Link href={`/admin/investigations/${f.case_id}`} className="text-sm font-medium text-brand">
                          Case
                        </Link>
                        {f.active && (
                          <Button size="sm" variant="outline" onClick={() => setSel(f)}>
                            Re-review
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              total={flags.data!.total}
              limit={flags.data!.limit}
              offset={flags.data!.offset}
              onChange={setOffset}
            />
          </>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader
          eyebrow="Signals"
          title="Intelligence signals"
          description="Pseudonymous, explainable leads. Reviewing a signal never creates a record."
        />
        {signals.isLoading ? (
          <TableSkeleton rows={2} />
        ) : signals.data?.items.length === 0 ? (
          <p className="p-5 text-sm text-slate">No open signals.</p>
        ) : (
          <ul className="divide-y divide-line">
            {signals.data?.items.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-navy">{titleCase(s.signal_type)}</span>
                    <Pill tone={s.confidence === "HIGH" ? "bad" : "warn"}>{titleCase(s.confidence)}</Pill>
                  </div>
                  <p className="mt-0.5 text-[13px] text-slate">{s.explanation}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => review.mutate({ id: s.id, status: "REVIEWED" })}>
                    Mark reviewed
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => review.mutate({ id: s.id, status: "DISMISSED" })}>
                    Dismiss
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog
        open={!!sel}
        onClose={() => setSel(null)}
        title="Periodic review"
        description="Re-confirm that this record should stand. It will be scheduled for another review."
      >
        <div className="space-y-4">
          <Field
            label="Reason (recorded)"
            required
            error={reason.length > 0 && reason.length < 20 ? "At least 20 characters" : undefined}
          >
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSel(null)}>
              Cancel
            </Button>
            <Button disabled={reason.length < 20} loading={renew.isPending} onClick={() => renew.mutate(undefined)}>
              Confirm record stands
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
