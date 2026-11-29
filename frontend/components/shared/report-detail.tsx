"use client";

import { STATUS_TONE } from "@/components/shared/report-constants";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";
import { Mono, Pill } from "@/components/ui/misc";
import { Fraud } from "@/lib/api/endpoints";
import type { FraudReport } from "@/lib/api/types";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { useAction } from "@/lib/hooks/queries";
import { useQuery } from "@tanstack/react-query";

/** Drawer showing a report, its status history and evidence. */
export function ReportDetail({ r, onClose }: { r: FraudReport | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const detail = useQuery({ queryKey: ["fraud-report", r?.id], queryFn: () => Fraud.get(r!.id), enabled: !!r });
  const add = useAction(
    () =>
      Fraud.addEvidence(r!.id, {
        kind: "NOTE",
        description: text.slice(0, 200) || "Additional information",
        content: text,
      }),
    {
      success: "Evidence added",
      onSuccess: () => {
        setText("");
        qc.invalidateQueries({ queryKey: ["fraud-report", r?.id] });
      },
    },
  );
  if (!r) return null;
  const open = !["RESOLVED", "DISMISSED"].includes(r.status);
  return (
    <Dialog
      open
      onClose={onClose}
      title={titleCase(r.category)}
      description={`Filed ${formatDateTime(r.created_at)}`}
      className="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Pill tone={STATUS_TONE[r.status]}>{titleCase(r.status)}</Pill>
          <span className="text-xs text-slate">
            Report ID <Mono>{r.id.slice(0, 8)}</Mono>
          </span>
        </div>
        <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm text-ink">{r.description}</p>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate">Your evidence</p>
          {detail.isLoading ? (
            <p className="text-sm text-slate">Loading…</p>
          ) : detail.data?.evidence.length ? (
            <ul className="space-y-2">
              {detail.data.evidence.map((e) => (
                <li key={e.id} className="rounded-lg border border-line p-3 text-sm">
                  <span className="font-medium text-navy">{titleCase(e.kind)}</span> ·{" "}
                  <span className="text-xs text-slate">{formatDate(e.created_at)}</span>
                  <p className="mt-1 whitespace-pre-wrap text-slate">{e.content ?? e.description}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate">No evidence attached yet.</p>
          )}
        </div>
        {open && (
          <div className="space-y-2">
            <Field label="Add more information">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} />
            </Field>
            <Button
              size="sm"
              disabled={text.trim().length < 3}
              loading={add.isPending}
              onClick={() => add.mutate(undefined)}
            >
              Attach
            </Button>
          </div>
        )}
        <p className="text-xs text-slate">
          Investigation details are confidential. You&apos;ll be notified of the outcome.
        </p>
      </div>
    </Dialog>
  );
}
