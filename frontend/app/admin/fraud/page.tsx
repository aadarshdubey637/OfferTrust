"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CATEGORIES } from "@/components/shared/report-constants";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Pill, Table, Td, Th } from "@/components/ui/misc";
import { useRouter } from "next/navigation";
import { Admin, Fraud } from "@/lib/api/endpoints";
import type { FraudReport } from "@/lib/api/types";
import { formatDate, titleCase } from "@/lib/format";
import { useAction, useCases, useFraudReports } from "@/lib/hooks/queries";

const TONE = {
  SUBMITTED: "brand",
  TRIAGED: "brand",
  INVESTIGATING: "warn",
  NEEDS_EVIDENCE: "warn",
  RESOLVED: "ok",
  DISMISSED: "neutral",
} as const;

export default function FraudQueue() {
  const router = useRouter();
  const qc = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [triage, setTriage] = useState<FraudReport | null>(null);
  const [tStatus, setTStatus] = useState("TRIAGED");
  const [note, setNote] = useState("");
  const { data, isLoading, error, refetch } = useFraudReports({ limit: 10, offset, status, category });
  const cases = useCases({ limit: 100 });
  const caseByReport = new Map((cases.data?.items ?? []).map((c) => [c.report_id, c.id]));
  const open = useAction((id: string) => Admin.openCase(id), {
    success: "Case opened",
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["cases"] });
      qc.invalidateQueries({ queryKey: ["fraud-reports"] });
      router.push(`/admin/investigations/${c.id}`);
    },
  });
  const doTriage = useAction(() => Fraud.triage(triage!.id, { status: tStatus, note: note || undefined }), {
    success: "Report updated",
    onSuccess: () => {
      setTriage(null);
      setNote("");
      qc.invalidateQueries({ queryKey: ["fraud-reports"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Fraud reports"
        subtitle="Reports are leads, not findings. Triage them, open a case, and decide on evidence."
      />
      <Card>
        <CardHeader eyebrow="Reports" title="Report inbox" className="border-b border-line" />
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
            aria-label="Filter by status"
            className="w-auto min-w-40"
          >
            <option value="">All statuses</option>
            {Object.keys(TONE).map((s) => (
              <option key={s} value={s}>
                {titleCase(s)}
              </option>
            ))}
          </Select>
          <Select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setOffset(0);
            }}
            aria-label="Filter by category"
            className="w-auto min-w-48"
          >
            <option value="">All categories</option>
            {CATEGORIES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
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
            icon={<Flag className="h-6 w-6" />}
            title="No fraud reports found"
            message="Nothing matches these filters."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th>Summary</Th>
                  <Th>Filed</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data!.items.map((r) => {
                  const caseId = caseByReport.get(r.id);
                  return (
                    <tr key={r.id}>
                      <Td className="font-medium text-navy">{titleCase(r.category)}</Td>
                      <Td className="max-w-sm">
                        <p className="line-clamp-2 text-[13px] text-slate">{r.description}</p>
                      </Td>
                      <Td className="whitespace-nowrap text-slate">{formatDate(r.created_at)}</Td>
                      <Td>
                        <Pill tone={TONE[r.status]}>{titleCase(r.status)}</Pill>
                      </Td>
                      <Td>
                        <div className="flex gap-2">
                          {caseId ? (
                            <Link href={`/admin/investigations/${caseId}`} className="text-sm font-medium text-brand">
                              Open case
                            </Link>
                          ) : (
                            !["RESOLVED", "DISMISSED"].includes(r.status) && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => setTriage(r)}>
                                  Triage
                                </Button>
                                <Button size="sm" loading={open.isPending} onClick={() => open.mutate(r.id)}>
                                  Open case
                                </Button>
                              </>
                            )
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>
      <Dialog
        open={!!triage}
        onClose={() => setTriage(null)}
        title="Triage report"
        description="Triage doesn't flag anyone. Dismissals need a reason."
      >
        <div className="space-y-4">
          <Field label="Status">
            <Select value={tStatus} onChange={(e) => setTStatus(e.target.value)}>
              <option value="TRIAGED">Triaged</option>
              <option value="NEEDS_EVIDENCE">Needs more evidence from reporter</option>
              <option value="DISMISSED">Dismiss</option>
            </Select>
          </Field>
          <Field label="Note" required={tStatus === "DISMISSED"}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTriage(null)}>
              Cancel
            </Button>
            <Button
              disabled={tStatus === "DISMISSED" && !note.trim()}
              loading={doTriage.isPending}
              onClick={() => doTriage.mutate(undefined)}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
