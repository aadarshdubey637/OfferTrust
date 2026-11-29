"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldQuestion } from "lucide-react";
import { use, useState } from "react";
import { AppealsCard } from "@/components/admin/investigation/appeals-card";
import { DecisionCard, type DecisionDraft } from "@/components/admin/investigation/decision-card";
import { EvidenceCard, type EvidenceDraft } from "@/components/admin/investigation/evidence-card";
import { ReportCard } from "@/components/admin/investigation/report-card";
import { type CaseSummary, SummaryCard } from "@/components/admin/investigation/summary-card";
import { TimelineCard } from "@/components/admin/investigation/timeline-card";
import { ErrorState, PageHeader } from "@/components/shared/page";
import { Card } from "@/components/ui/card";
import { Mono, Pill, Skeleton } from "@/components/ui/misc";
import { Admin, Offers } from "@/lib/api/endpoints";
import { formatDateTime, titleCase } from "@/lib/format";
import { useAction, useCase } from "@/lib/hooks/queries";
import { useMe } from "@/lib/hooks/queries";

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
  const [ev, setEv] = useState<EvidenceDraft>({ kind: "NOTE", description: "", content: "" });
  const [dec, setDec] = useState<DecisionDraft>({ decision: "NO_ISSUE", reason: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [flagUser, setFlagUser] = useState(false);
  const [flagOrg, setFlagOrg] = useState(false);
  const [summary, setSummary] = useState<CaseSummary | null>(null);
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
          <ReportCard report={d.report} offerTrustId={offer.data?.offertrust_id} />
          <EvidenceCard
            evidence={d.evidence}
            canCite={canDecide && dec.decision === "VERIFIED_ISSUE"}
            picked={picked}
            onPickedChange={setPicked}
            draft={ev}
            onDraftChange={setEv}
            adding={addEv.isPending}
            onAdd={() => addEv.mutate(undefined)}
          />
          <TimelineCard
            timeline={d.timeline}
            note={note}
            onNoteChange={setNote}
            adding={addNote.isPending}
            onAdd={() => addNote.mutate(undefined)}
          />
        </div>

        <div className="space-y-6">
          <SummaryCard summary={summary} loading={sum.isPending} onGenerate={() => sum.mutate(undefined)} />
          <DecisionCard
            current={current}
            meId={me?.id}
            status={d.case.status}
            canDecide={canDecide}
            draft={dec}
            onDraftChange={setDec}
            hasOffer={!!offer.data}
            orgIdForFlag={orgIdForFlag}
            flagUser={flagUser}
            onFlagUserChange={setFlagUser}
            flagOrg={flagOrg}
            onFlagOrgChange={setFlagOrg}
            pickedCount={picked.length}
            deciding={decide.isPending}
            onDecide={() => decide.mutate(undefined)}
          />
          {d.appeals.length > 0 && <AppealsCard appeals={d.appeals} />}
        </div>
      </div>
    </>
  );
}
