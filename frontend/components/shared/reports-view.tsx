"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Flag, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Pill } from "@/components/ui/misc";
import { Fraud } from "@/lib/api/endpoints";
import type { FraudReport } from "@/lib/api/types";
import { formatDate, titleCase } from "@/lib/format";
import { useAction, useAppeals, useFraudReports } from "@/lib/hooks/queries";
import { STATUS_TONE } from "@/components/shared/report-constants";
import { ReportForm } from "@/components/shared/report-form";
import { ReportDetail } from "@/components/shared/report-detail";

function Inner({ subtitle }: { subtitle: string }) {
  const sp = useSearchParams();
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(!!sp.get("offer"));
  const [sel, setSel] = useState<FraudReport | null>(null);
  const [appealCase, setAppealCase] = useState<string | null>(sp.get("appeal"));
  const [grounds, setGrounds] = useState("");
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useFraudReports({ limit: 10, offset });
  const appeals = useAppeals({ limit: 20 });
  const appeal = useAction(() => Fraud.submitAppeal(appealCase!, grounds), {
    success: "Appeal submitted",
    onSuccess: () => {
      setAppealCase(null);
      setGrounds("");
      qc.invalidateQueries({ queryKey: ["appeals"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Fraud reports"
        subtitle={subtitle}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New report
          </Button>
        }
      />
      <Card>
        <CardHeader title="Your reports" />
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} compact />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<Flag className="h-6 w-6" />}
            title="No fraud reports found"
            message="If something about an offer or recruiter seems wrong, report it. Reviewers investigate with evidence."
            action={
              <Button size="sm" onClick={() => setCreating(true)}>
                Report an issue
              </Button>
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {data!.items.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => setSel(r)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-surface-subtle"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-navy">{titleCase(r.category)}</p>
                      <p className="line-clamp-1 text-[13px] text-slate">{r.description}</p>
                      <p className="mt-0.5 text-xs text-slate">{formatDate(r.created_at)}</p>
                    </div>
                    <Pill tone={STATUS_TONE[r.status]}>{titleCase(r.status)}</Pill>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader
          title="Appeals"
          description="If a decision affected your offer or organization, you can appeal it. A different reviewer will examine it."
          action={
            <Button variant="outline" size="sm" onClick={() => setAppealCase("")}>
              Submit an appeal
            </Button>
          }
        />
        {appeals.data && appeals.data.items.length > 0 ? (
          <ul className="divide-y divide-line">
            {appeals.data.items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
                <span className="text-ink">Appeal filed {formatDate(a.created_at)}</span>
                <Pill tone={a.status === "OVERTURNED" ? "ok" : a.status === "UPHELD" ? "bad" : "warn"}>
                  {titleCase(a.status)}
                </Pill>
              </li>
            ))}
          </ul>
        ) : (
          <CardBody className="text-sm text-slate">No appeals submitted.</CardBody>
        )}
      </Card>

      <ReportForm open={creating} onClose={() => setCreating(false)} defaultOffer={sp.get("offer") ?? undefined} />
      <ReportDetail r={sel} onClose={() => setSel(null)} />
      <Dialog
        open={appealCase !== null}
        onClose={() => setAppealCase(null)}
        title="Appeal a decision"
        description="Explain why the decision should be reviewed. Include any new information."
      >
        <div className="space-y-4">
          <Field label="Case ID" hint="Provided in your notification about the decision." required>
            <Input
              value={appealCase ?? ""}
              onChange={(e) => setAppealCase(e.target.value.trim())}
              className="font-mono"
            />
          </Field>
          <Field
            label="Grounds for appeal"
            required
            error={grounds.length > 0 && grounds.length < 20 ? "At least 20 characters" : undefined}
          >
            <Textarea value={grounds} onChange={(e) => setGrounds(e.target.value)} maxLength={3000} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAppealCase(null)}>
              Cancel
            </Button>
            <Button
              disabled={!appealCase || grounds.length < 20}
              loading={appeal.isPending}
              onClick={() => appeal.mutate(undefined)}
            >
              Submit appeal
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function ReportsView({ subtitle }: { subtitle: string }) {
  return (
    <Suspense>
      <Inner subtitle={subtitle} />
    </Suspense>
  );
}
