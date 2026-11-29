import { Gavel } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Pill } from "@/components/ui/misc";
import type { Decision } from "@/lib/api/types";
import { formatDateTime, titleCase } from "@/lib/format";

const DECISIONS: [string, string][] = [
  ["VERIFIED_ISSUE", "Verified issue — evidence confirms the problem"],
  ["NO_ISSUE", "No issue found"],
  ["INSUFFICIENT_EVIDENCE", "Insufficient evidence"],
  ["REFERRED", "Referred onward"],
];

export interface DecisionDraft {
  decision: string;
  reason: string;
}

/** Current decision summary plus the form for recording a new decision. */
export function DecisionCard({
  current,
  meId,
  status,
  canDecide,
  draft,
  onDraftChange,
  hasOffer,
  orgIdForFlag,
  flagUser,
  onFlagUserChange,
  flagOrg,
  onFlagOrgChange,
  pickedCount,
  deciding,
  onDecide,
}: {
  current: Decision | undefined;
  meId: string | undefined;
  status: string;
  canDecide: boolean;
  draft: DecisionDraft;
  onDraftChange: (draft: DecisionDraft) => void;
  hasOffer: boolean;
  orgIdForFlag: string | null | undefined;
  flagUser: boolean;
  onFlagUserChange: (v: boolean) => void;
  flagOrg: boolean;
  onFlagOrgChange: (v: boolean) => void;
  pickedCount: number;
  deciding: boolean;
  onDecide: () => void;
}) {
  return (
    <Card>
      <CardHeader eyebrow="Outcome" title="Decision" />
      <CardBody className="space-y-4">
        {current && (
          <div className="rounded-lg bg-muted p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={current.decision === "VERIFIED_ISSUE" ? "bad" : "ok"}>{titleCase(current.decision)}</Pill>
              {current.flag_applied && <Pill tone="bad">Restricted record applied</Pill>}
            </div>
            <p className="mt-2 text-[13px] text-ink">{current.reason}</p>
            <p className="mt-1 text-xs text-slate">
              {formatDateTime(current.created_at)}
              {current.review_due_at && ` · review due ${formatDateTime(current.review_due_at)}`}
            </p>
            {current.decided_by === meId && (
              <p className="mt-1 text-xs text-slate">
                You made this decision; another reviewer must handle any appeal.
              </p>
            )}
          </div>
        )}
        {canDecide ? (
          <>
            <Field label="Outcome">
              <Select value={draft.decision} onChange={(e) => onDraftChange({ ...draft, decision: e.target.value })}>
                {DECISIONS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Reason (recorded)"
              required
              error={draft.reason.length > 0 && draft.reason.length < 20 ? "At least 20 characters" : undefined}
            >
              <Textarea
                value={draft.reason}
                onChange={(e) => onDraftChange({ ...draft, reason: e.target.value })}
                maxLength={3000}
              />
            </Field>
            {draft.decision === "VERIFIED_ISSUE" && (
              <fieldset className="space-y-2 rounded-lg border border-line p-3 text-sm">
                <legend className="px-1 text-[13px] font-medium">Restricted records (optional)</legend>
                <p className="text-xs text-slate">
                  Cite at least one evidence item. The reported offer is always recorded. Name additional parties
                  explicitly:
                </p>
                {hasOffer && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={flagUser}
                      onChange={(e) => onFlagUserChange(e.target.checked)}
                    />
                    Candidate account that submitted the offer
                  </label>
                )}
                {orgIdForFlag && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={flagOrg}
                      onChange={(e) => onFlagOrgChange(e.target.checked)}
                    />
                    Organization named in the offer/report
                  </label>
                )}
                <p className="text-xs text-slate">{pickedCount} evidence item(s) cited.</p>
              </fieldset>
            )}
            <Button
              className="w-full"
              variant={draft.decision === "VERIFIED_ISSUE" ? "danger" : "primary"}
              disabled={draft.reason.length < 20 || (draft.decision === "VERIFIED_ISSUE" && pickedCount === 0)}
              loading={deciding}
              onClick={onDecide}
            >
              <Gavel className="h-4 w-4" /> Record decision
            </Button>
          </>
        ) : (
          <p className="text-[13px] text-slate">
            Decisions are closed while the case is {status.toLowerCase()}.{" "}
            {status === "DECIDED" && "The affected party may still appeal."}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
