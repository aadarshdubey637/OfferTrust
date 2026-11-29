"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { CheckResultBadge, LifecycleBadge, VerificationBadge } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Mono, Skeleton, Table, Td, Th } from "@/components/ui/misc";
import { Admin } from "@/lib/api/endpoints";
import type { Offer } from "@/lib/api/types";
import { formatDate, titleCase } from "@/lib/format";
import { useAction, useVerification } from "@/lib/hooks/queries";
import { usePendingOffers } from "./use-pending";

const ACK = [
  "DUPLICATE",
  "INCONSISTENCY",
  "PROMPT_INJECTION",
  "CANDIDATE_MATCH",
  "OFFER_REFERENCE",
  "DOCUMENT_FORENSICS",
  "SENDER_IDENTITY",
];

function ReviewDialog({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const qc = useQueryClient();
  const ver = useVerification(offer.id);
  const [decision, setDecision] = useState("ACKNOWLEDGE_WARNINGS");
  const [ack, setAck] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const review = useAction(
    () =>
      Admin.reviewOffer(offer.id, { decision, reason, acknowledge: decision === "ACKNOWLEDGE_WARNINGS" ? ack : [] }),
    {
      success: "Review recorded",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["admin"] });
        qc.invalidateQueries({ queryKey: ["verification"] });
        onClose();
      },
    },
  );
  const warns = ver.data?.checks.filter((c) => c.result === "WARN").map((c) => c.check_type) ?? [];
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Review · ${offer.job_title}`}
      description="Reviewers can acknowledge warnings or change the review state. VERIFIED can never be forced — it needs satisfied checks."
      className="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Mono>{offer.offertrust_id}</Mono>
          <VerificationBadge status={offer.verification_status} />
          <LifecycleBadge status={offer.current_offer_status} />
        </div>
        {ver.isLoading ? (
          <Skeleton className="h-32" />
        ) : (
          <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {ver.data?.checks.map((c) => (
              <li key={c.check_type} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div>
                  <p className="font-medium text-navy">{titleCase(c.check_type)}</p>
                  <p className="text-[13px] text-slate">{c.explanation}</p>
                </div>
                <CheckResultBadge result={c.result} />
              </li>
            ))}
          </ul>
        )}
        <Field label="Action">
          <Select value={decision} onChange={(e) => setDecision(e.target.value)}>
            <option value="ACKNOWLEDGE_WARNINGS">Acknowledge warnings (engine re-evaluates)</option>
            <option value="REOPEN">Reopen for review</option>
            <option value="EVIDENCE_REVIEW">Mark: evidence review</option>
            <option value="PARTIALLY_VERIFIED">Mark: partially verified</option>
            <option value="UNCONFIRMED">Mark: unconfirmed</option>
            <option value="DISPUTED">Mark: disputed</option>
            <option value="REJECTED">Mark: rejected</option>
          </Select>
        </Field>
        {decision === "ACKNOWLEDGE_WARNINGS" && (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium">Warnings to acknowledge</legend>
            <div className="flex flex-wrap gap-3">
              {ACK.map((a) => (
                <label key={a} className={`flex items-center gap-2 text-sm ${warns.includes(a) ? "" : "text-slate"}`}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand"
                    checked={ack.includes(a)}
                    onChange={(e) => setAck(e.target.checked ? [...ack, a] : ack.filter((x) => x !== a))}
                  />
                  {titleCase(a)}
                  {warns.includes(a) && <span className="text-warn">●</span>}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Field
          label="Reason (recorded in the audit trail)"
          required
          error={reason.length > 0 && reason.length < 10 ? "At least 10 characters" : undefined}
        >
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={reason.length < 10 || (decision === "ACKNOWLEDGE_WARNINGS" && ack.length === 0)}
            loading={review.isPending}
            onClick={() => review.mutate(undefined)}
          >
            Record review
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export default function VerificationQueue() {
  const [offset, setOffset] = useState(0);
  const [sel, setSel] = useState<Offer | null>(null);
  const { data, isLoading, error, refetch } = usePendingOffers(offset);
  return (
    <>
      <PageHeader
        title="Verification queue"
        subtitle="Offers whose signals need a human decision. Review the evidence, then record a reasoned action."
      />
      <Card>
        <CardHeader eyebrow="Queue" title="Pending offers" className="border-b border-line" />
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<ListChecks className="h-6 w-6" />}
            title="The queue is clear"
            message="No offers are waiting for review."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Role</Th>
                  <Th>Offer ID</Th>
                  <Th>Updated</Th>
                  <Th>Status</Th>
                  <Th>Verification</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data!.items.map((o) => (
                  <tr key={o.id}>
                    <Td className="font-medium text-navy">
                      {o.job_title}
                      <span className="block text-xs font-normal text-slate">
                        {o.organization_name ?? o.claimed_company_name ?? "No company linked"}
                      </span>
                    </Td>
                    <Td>
                      <Mono>{o.offertrust_id}</Mono>
                    </Td>
                    <Td className="text-slate">{formatDate(o.updated_at)}</Td>
                    <Td>
                      <LifecycleBadge status={o.current_offer_status} />
                    </Td>
                    <Td>
                      <VerificationBadge status={o.verification_status} />
                    </Td>
                    <Td>
                      <Button size="sm" variant="outline" onClick={() => setSel(o)}>
                        Review
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>
      {sel && <ReviewDialog offer={sel} onClose={() => setSel(null)} />}
    </>
  );
}
