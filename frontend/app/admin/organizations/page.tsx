"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { OrgBadge } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Skeleton, Table, Td, Th } from "@/components/ui/misc";
import { Admin, Orgs } from "@/lib/api/endpoints";
import type { Organization } from "@/lib/api/types";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { useAction } from "@/lib/hooks/queries";

function DecideDialog({ org, onClose }: { org: Organization; onClose: () => void }) {
  const qc = useQueryClient();
  const hist = useQuery({ queryKey: ["org-verification", org.id], queryFn: () => Orgs.verification(org.id) });
  const [status, setStatus] = useState("VERIFIED");
  const [text, setText] = useState("");
  const [evidence, setEvidence] = useState("");
  const decide = useAction(
    () =>
      Admin.decideOrg(org.id, {
        status,
        explanation: text,
        evidence_references: evidence
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    {
      success: "Decision recorded",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["admin"] });
        qc.invalidateQueries({ queryKey: ["orgs"] });
        onClose();
      },
    },
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Review · ${org.display_name}`}
      description={`${org.legal_name}${org.official_domain ? ` · ${org.official_domain}` : ""}`}
      className="max-w-2xl"
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate">Evidence & history</p>
          {hist.isLoading ? (
            <Skeleton className="h-24" />
          ) : hist.data?.history.length === 0 ? (
            <p className="rounded-lg bg-muted p-3 text-sm text-slate">
              No domain proof or evidence submitted. Verification then needs reviewer-supplied evidence.
            </p>
          ) : (
            <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {hist.data?.history.map((h) => (
                <li key={h.id} className="p-3 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-navy">{titleCase(h.method)}</span>
                    <span className="text-xs text-slate">{formatDateTime(h.created_at)}</span>
                  </div>
                  {h.explanation && <p className="text-[13px] text-slate">{h.explanation}</p>}
                  {h.evidence_references.length > 0 && (
                    <p className="mt-1 break-all font-mono text-[11px] text-slate">
                      {h.evidence_references.join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field label="Decision">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="VERIFIED">Verify (valid 12 months)</option>
            <option value="REJECTED">Reject</option>
            <option value="SUSPENDED">Suspend</option>
            <option value="PENDING">Keep pending</option>
          </Select>
        </Field>
        <Field
          label="Explanation"
          required
          error={text.length > 0 && text.length < 10 ? "At least 10 characters" : undefined}
        >
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
        </Field>
        <Field
          label="Reviewer evidence references (optional, one per line)"
          hint="Needed to verify when the organization supplied no proof."
        >
          <Textarea value={evidence} onChange={(e) => setEvidence(e.target.value)} className="min-h-16" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={status === "VERIFIED" ? "success" : status === "PENDING" ? "primary" : "danger"}
            disabled={text.length < 10}
            loading={decide.isPending}
            onClick={() => decide.mutate(undefined)}
          >
            Record decision
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export default function OrganizationsQueue() {
  const [offset, setOffset] = useState(0);
  const [sel, setSel] = useState<Organization | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "pending-orgs", offset],
    queryFn: () => Admin.pendingOrgs({ limit: 10, offset }),
  });
  return (
    <>
      <PageHeader
        title="Organization verification"
        subtitle="Organizations that have started verification. Domain proof alone never verifies an organization — a reviewer decides."
      />
      <Card>
        <CardHeader eyebrow="Onboarding" title="Organizations" className="border-b border-line" />
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title="No organizations waiting"
            message="Pending organizations will appear here."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Organization</Th>
                  <Th>Domain</Th>
                  <Th>Registered</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data!.items.map((o) => (
                  <tr key={o.id}>
                    <Td className="font-medium text-navy">
                      {o.display_name}
                      <span className="block text-xs font-normal text-slate">{o.legal_name}</span>
                    </Td>
                    <Td>{o.official_domain ?? "—"}</Td>
                    <Td className="text-slate">{formatDate(o.created_at)}</Td>
                    <Td>
                      <OrgBadge status={o.verification_status} />
                    </Td>
                    <Td>
                      <Button size="sm" onClick={() => setSel(o)}>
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
      {sel && <DecideDialog org={sel} onClose={() => setSel(null)} />}
    </>
  );
}
