"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Gavel, ShieldQuestion } from "lucide-react";
import { use, useState } from "react";
import { ErrorState, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Mono, Pill, Skeleton } from "@/components/ui/misc";
import { Admin, Offers } from "@/lib/api/endpoints";
import { formatDateTime, titleCase } from "@/lib/format";
import { useAction, useCase } from "@/lib/hooks/queries";
import { useMe } from "@/lib/hooks/queries";

const DECISIONS: [string, string][] = [
  ["VERIFIED_ISSUE", "Verified issue — evidence confirms the problem"],
  ["NO_ISSUE", "No issue found"],
  ["INSUFFICIENT_EVIDENCE", "Insufficient evidence"],
  ["REFERRED", "Referred onward"],
];
const KINDS = ["NOTE", "MESSAGE_TEXT", "URL", "SCREENSHOT_REFERENCE", "DOCUMENT_REFERENCE", "PAYMENT_REQUEST"];

export default function CaseWorkspace({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = use(params);
  const qc = useQueryClient();
  const { data: me } = useMe();
  const c = useCase(caseId);
  const rep = c.data?.report;
  const offer = useQuery({
    queryKey: ["offer", rep?.reported_offer_id],
    queryFn: () => Offers.get(rep!.reported_offer_id!),
    enabled: !!rep?.reported_offer_id,
  });
  const [note, setNote] = useState("");
  const [ev, setEv] = useState({ kind: "NOTE", description: "", content: "" });
  const [dec, setDec] = useState({ decision: "NO_ISSUE", reason: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [flagUser, setFlagUser] = useState(false);
  const [flagOrg, setFlagOrg] = useState(false);
  const [summary, setSummary] = useState<{ summary: string; source: string; notice: string } | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["case", caseId] });
    qc.invalidateQueries({ queryKey: ["cases"] });
    qc.invalidateQueries({ queryKey: ["admin"] });
    qc.invalidateQueries({ queryKey: ["flags"] });
  };

  const addNote = useAction(() => Admin.caseNote(caseId, note), {
    success: "Note added",
    onSuccess: () => {
      setNote("");
      refresh();
    },
  });
  const addEv = useAction(
    () => Admin.caseEvidence(caseId, { kind: ev.kind, description: ev.description, content: ev.content || undefined }),
    {
      success: "Evidence added",
      onSuccess: () => {
        setEv({ kind: "NOTE", description: "", content: "" });
        refresh();
      },
    },
  );
  const sum = useAction(() => Admin.caseSummary(caseId), { onSuccess: setSummary });
  const decide = useAction(
    () => {
      const flag_targets: { entity_type: string; entity_id: string }[] = [];
      if (dec.decision === "VERIFIED_ISSUE") {
        if (flagUser && offer.data) flag_targets.push({ entity_type: "USER", entity_id: offer.data.candidate_id });
        if (flagOrg) {
          const oid = rep?.reported_org_id ?? offer.data?.organization_id;
          if (oid) flag_targets.push({ entity_type: "ORGANIZATION", entity_id: oid });
        }
      }
      return Admin.decide(caseId, { decision: dec.decision, reason: dec.reason, evidence_ids: picked, flag_targets });
    },
    {
      success: "Decision recorded",
      onSuccess: () => {
        setDec({ decision: "NO_ISSUE", reason: "" });
        setPicked([]);
        refresh();
      },
    },
  );

  if (c.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64" />
      </div>
    );
  if (c.error || !c.data)
    return (
      <Card>
        <ErrorState error={c.error} onRetry={() => c.refetch()} />
      </Card>
    );
  const d = c.data;
  const current = d.decisions.find((x) => !x.superseded);
  const canDecide = ["OPEN"].includes(d.case.status);
  const orgIdForFlag = rep?.reported_org_id ?? offer.data?.organization_id;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Investigations", href: "/admin/investigations" }, { label: d.case.case_number }]}
        title={
          <>
            {titleCase(d.report.category)} <Mono className="ml-1 text-base text-slate">{d.case.case_number}</Mono>
          </>
        }
        subtitle={`Opened ${formatDateTime(d.case.created_at)}`}
        actions={
          <Pill tone={d.case.status === "OPEN" ? "warn" : d.case.status === "APPEALED" ? "bad" : "brand"}>
            {titleCase(d.case.status)}
          </Pill>
        }
      />
      <p className="mb-5 flex items-center gap-2 rounded-xl bg-muted p-3 text-[13px] text-slate">
        <ShieldQuestion className="h-4 w-4" /> Human review required. Nothing here is flagged automatically, and AI
        output is advisory only.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Report" />
            <CardBody className="space-y-2 text-sm">
              <p className="whitespace-pre-wrap text-ink">{d.report.description}</p>
              <p className="text-xs text-slate">
                Reported entity: {d.report.reported_entity_label ?? "—"}{" "}
                {d.report.reported_offer_id && (
                  <>
                    · offer <Mono>{offer.data?.offertrust_id ?? "…"}</Mono>
                  </>
                )}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`Evidence (${d.evidence.length})`} />
            {d.evidence.length === 0 ? (
              <p className="p-5 text-sm text-slate">No evidence submitted yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {d.evidence.map((e) => (
                  <li key={e.id} className="px-5 py-3.5 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-navy">{titleCase(e.kind)}</p>
                        <p className="text-[13px] text-slate">{e.description}</p>
                        {e.content && (
                          <pre className="mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-2 text-xs text-ink">
                            {e.content}
                          </pre>
                        )}
                        <p className="mt-1 text-[11px] text-slate">
                          {formatDateTime(e.created_at)}
                          {e.content_hash && (
                            <>
                              {" "}
                              · SHA-256 <Mono>{e.content_hash.slice(0, 10)}…</Mono>
                            </>
                          )}
                        </p>
                      </div>
                      {canDecide && dec.decision === "VERIFIED_ISSUE" && (
                        <label className="flex shrink-0 items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-brand"
                            checked={picked.includes(e.id)}
                            onChange={(x) =>
                              setPicked(x.target.checked ? [...picked, e.id] : picked.filter((p) => p !== e.id))
                            }
                          />
                          Cite
                        </label>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <CardBody className="border-t border-line">
              <p className="mb-2 text-[13px] font-medium text-ink">Add evidence</p>
              <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                <Select
                  value={ev.kind}
                  onChange={(e) => setEv({ ...ev, kind: e.target.value })}
                  aria-label="Evidence type"
                >
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {titleCase(k)}
                    </option>
                  ))}
                </Select>
                <Input
                  value={ev.description}
                  onChange={(e) => setEv({ ...ev, description: e.target.value })}
                  placeholder="Description"
                  aria-label="Evidence description"
                />
              </div>
              <Textarea
                className="mt-3 min-h-16"
                value={ev.content}
                onChange={(e) => setEv({ ...ev, content: e.target.value })}
                placeholder="Content (optional)"
                aria-label="Evidence content"
              />
              <Button
                className="mt-3"
                size="sm"
                disabled={ev.description.length < 3}
                loading={addEv.isPending}
                onClick={() => addEv.mutate(undefined)}
              >
                Add evidence
              </Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Timeline & notes" />
            <CardBody>
              <ol className="relative space-y-4 border-l border-line pl-5">
                {d.timeline.map((t) => (
                  <li key={t.id} className="relative">
                    <span
                      className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-white"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-navy">{titleCase(t.event_type)}</p>
                    {t.note && <p className="text-[13px] text-slate">{t.note}</p>}
                    <p className="text-xs text-slate">{formatDateTime(t.created_at)}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-5 flex gap-2">
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Internal note (not shared)"
                  aria-label="Internal note"
                />
                <Button
                  variant="outline"
                  disabled={note.length < 3}
                  loading={addNote.isPending}
                  onClick={() => addNote.mutate(undefined)}
                >
                  Add note
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Advisory summary" description="AI or rule-based. Never a finding." />
            <CardBody>
              {summary ? (
                <>
                  <p className="text-sm text-ink">{summary.summary}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-slate">
                    <Bot className="h-3.5 w-3.5" /> {summary.source === "AI" ? "AI-generated" : "Rule-based"} ·{" "}
                    {summary.notice}
                  </p>
                </>
              ) : (
                <Button variant="outline" size="sm" loading={sum.isPending} onClick={() => sum.mutate(undefined)}>
                  <Bot className="h-4 w-4" /> Generate summary
                </Button>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Decision" />
            <CardBody className="space-y-4">
              {current && (
                <div className="rounded-lg bg-muted p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={current.decision === "VERIFIED_ISSUE" ? "bad" : "ok"}>
                      {titleCase(current.decision)}
                    </Pill>
                    {current.flag_applied && <Pill tone="bad">Restricted record applied</Pill>}
                  </div>
                  <p className="mt-2 text-[13px] text-ink">{current.reason}</p>
                  <p className="mt-1 text-xs text-slate">
                    {formatDateTime(current.created_at)}
                    {current.review_due_at && ` · review due ${formatDateTime(current.review_due_at)}`}
                  </p>
                  {current.decided_by === me?.id && (
                    <p className="mt-1 text-xs text-slate">
                      You made this decision; another reviewer must handle any appeal.
                    </p>
                  )}
                </div>
              )}
              {canDecide ? (
                <>
                  <Field label="Outcome">
                    <Select value={dec.decision} onChange={(e) => setDec({ ...dec, decision: e.target.value })}>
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
                    error={dec.reason.length > 0 && dec.reason.length < 20 ? "At least 20 characters" : undefined}
                  >
                    <Textarea
                      value={dec.reason}
                      onChange={(e) => setDec({ ...dec, reason: e.target.value })}
                      maxLength={3000}
                    />
                  </Field>
                  {dec.decision === "VERIFIED_ISSUE" && (
                    <fieldset className="space-y-2 rounded-lg border border-line p-3 text-sm">
                      <legend className="px-1 text-[13px] font-medium">Restricted records (optional)</legend>
                      <p className="text-xs text-slate">
                        Cite at least one evidence item. The reported offer is always recorded. Name additional parties
                        explicitly:
                      </p>
                      {offer.data && (
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-brand"
                            checked={flagUser}
                            onChange={(e) => setFlagUser(e.target.checked)}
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
                            onChange={(e) => setFlagOrg(e.target.checked)}
                          />
                          Organization named in the offer/report
                        </label>
                      )}
                      <p className="text-xs text-slate">{picked.length} evidence item(s) cited.</p>
                    </fieldset>
                  )}
                  <Button
                    className="w-full"
                    variant={dec.decision === "VERIFIED_ISSUE" ? "danger" : "primary"}
                    disabled={dec.reason.length < 20 || (dec.decision === "VERIFIED_ISSUE" && picked.length === 0)}
                    loading={decide.isPending}
                    onClick={() => decide.mutate(undefined)}
                  >
                    <Gavel className="h-4 w-4" /> Record decision
                  </Button>
                </>
              ) : (
                <p className="text-[13px] text-slate">
                  Decisions are closed while the case is {d.case.status.toLowerCase()}.{" "}
                  {d.case.status === "DECIDED" && "The affected party may still appeal."}
                </p>
              )}
            </CardBody>
          </Card>

          {d.appeals.length > 0 && (
            <Card>
              <CardHeader title="Appeals" />
              <ul className="divide-y divide-line">
                {d.appeals.map((a) => (
                  <li key={a.id} className="space-y-1 px-5 py-3.5 text-sm">
                    <Pill tone={a.status === "OVERTURNED" ? "ok" : a.status === "UPHELD" ? "bad" : "warn"}>
                      {titleCase(a.status)}
                    </Pill>
                    <p className="text-[13px] text-ink">{a.grounds}</p>
                    {a.decision_reason && <p className="text-xs text-slate">Reviewer: {a.decision_reason}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
