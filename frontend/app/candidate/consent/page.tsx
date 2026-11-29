"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Clock, KeyRound } from "lucide-react";
import { useState } from "react";
import { GrantAccessButton } from "@/components/candidate/grant-access";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/page";
import { ConsentBadge } from "@/components/shared/status";
import { ConfirmDialog, PERMISSION_LABEL, PermissionList } from "@/components/shared/widgets";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/form";
import { Consents } from "@/lib/api/endpoints";
import type { Consent } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { useAction, useConsents } from "@/lib/hooks/queries";

function History({ id }: { id: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["consent-history", id], queryFn: () => Consents.history(id) });
  if (isLoading) return <p className="text-xs text-slate">Loading access history…</p>;
  if (!data?.length) return <p className="text-xs text-slate">No access attempts recorded yet.</p>;
  return (
    <ul className="space-y-1 text-xs text-slate">
      {data.map((a) => (
        <li key={a.id}>
          {formatDateTime(a.created_at)} · {a.outcome} ·{" "}
          {a.permissions_used.map((p) => PERMISSION_LABEL[p] ?? p).join(", ")}
        </li>
      ))}
    </ul>
  );
}

function ApproveDialog({ c, onClose }: { c: Consent | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [sel, setSel] = useState<string[] | null>(null);
  const [days, setDays] = useState("");
  const perms = sel ?? c?.permissions ?? [];
  const approve = useAction(
    () =>
      Consents.approve(c!.id, {
        permissions: perms.length === c!.permissions.length ? undefined : perms,
        expires_in_days: days ? Number(days) : undefined,
      }),
    {
      success: "Access approved",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["consents"] });
        setSel(null);
        onClose();
      },
    },
  );
  if (!c) return null;
  return (
    <Dialog
      open
      onClose={() => {
        setSel(null);
        onClose();
      }}
      title="Review access request"
      description="Choose exactly what to share. You can revoke access at any time."
    >
      <div className="space-y-4">
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p className="text-xs font-medium text-slate">Purpose</p>
          <p className="mt-0.5 text-ink">{c.purpose}</p>
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink">Data to be shared (untick to withhold)</legend>
          <div className="space-y-2">
            {c.permissions.map((p) => (
              <label key={p} className="flex items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand"
                  checked={perms.includes(p)}
                  onChange={(e) => setSel(e.target.checked ? [...perms, p] : perms.filter((x) => x !== p))}
                />
                {PERMISSION_LABEL[p] ?? p}
                {p === "VIEW_COMPENSATION" && (
                  <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[11px] font-medium text-warn-ink">
                    Sensitive
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Access duration" hint={`Requested: until ${formatDate(c.expires_at)}`}>
          <Select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="">As requested</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
          </Select>
        </Field>
        <p className="text-xs text-slate">
          Scope: {c.scope === "ALL_OFFERS" ? "all of your offers" : "this offer only"}.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="success"
            disabled={perms.length === 0}
            loading={approve.isPending}
            onClick={() => approve.mutate(undefined)}
          >
            Approve access
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export default function ConsentCenter() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useConsents({ limit: 100 });
  const [approving, setApproving] = useState<Consent | null>(null);
  const [revoking, setRevoking] = useState<Consent | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const reject = useAction((id: string) => Consents.reject(id), {
    success: "Request declined",
    invalidate: [["consents"]],
  });
  const revoke = useAction(() => Consents.revoke(revoking!.id), {
    success: "Access revoked — it is blocked immediately",
    onSuccess: () => {
      setRevoking(null);
      qc.invalidateQueries({ queryKey: ["consents"] });
    },
  });
  const items = data?.items ?? [];
  const pending = items.filter((c) => c.status === "REQUESTED");
  const active = items.filter((c) => c.status === "ACTIVE");
  const past = items.filter((c) => !["REQUESTED", "ACTIVE"].includes(c.status));
  const [now] = useState(() => Date.now());
  const expiring = active.filter((c) => c.expires_at && new Date(c.expires_at).getTime() - now < 7 * 86400_000);

  const Row = ({ c, children }: { c: Consent; children?: React.ReactNode }) => (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ConsentBadge status={c.status} />
            <span className="text-xs text-slate">
              {c.scope === "ALL_OFFERS" ? "All your offers" : "Single offer"} · requested {formatDate(c.requested_at)}
            </span>
          </div>
          <p className="mt-2 text-sm text-ink">
            <span className="font-medium">Purpose:</span> {c.purpose}
          </p>
          <div className="mt-2">
            <PermissionList permissions={c.permissions} />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate">
            <Clock className="h-3.5 w-3.5" />{" "}
            {c.status === "ACTIVE"
              ? `Expires ${formatDate(c.expires_at)}`
              : c.revoked_at
                ? `Revoked ${formatDate(c.revoked_at)}`
                : c.expires_at
                  ? `Until ${formatDate(c.expires_at)}`
                  : ""}
          </p>
        </div>
        <div className="flex gap-2">{children}</div>
      </div>
      {c.status !== "REQUESTED" && (
        <div className="mt-3">
          <button
            onClick={() => setOpen(open === c.id ? null : c.id)}
            aria-expanded={open === c.id}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand"
          >
            Access history{" "}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open === c.id ? "rotate-180" : ""}`} />
          </button>
          {open === c.id && (
            <div className="mt-2 rounded-lg bg-muted p-3">
              <History id={c.id} />
            </div>
          )}
        </div>
      )}
    </li>
  );

  return (
    <>
      <PageHeader
        title="Your data. Your permission."
        subtitle="Recruiters see nothing about your offers unless you approve it. Every access is logged, and you can revoke at any time."
        actions={<GrantAccessButton />}
      />
      {isLoading ? (
        <Card>
          <TableSkeleton />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<KeyRound className="h-6 w-6" />}
            title="No active consent grants"
            message="When an HR professional asks to verify an offer, the request appears here for your decision."
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {expiring.length > 0 && (
            <p role="status" className="rounded-xl border border-warn-line bg-warn-soft p-3 text-sm text-warn-ink">
              {expiring.length} grant(s) expire within 7 days.
            </p>
          )}
          <Card>
            <CardHeader
              eyebrow="Requests"
              title={`Pending requests (${pending.length})`}
              description="Nothing is shared until you approve."
            />
            {pending.length === 0 ? (
              <p className="p-5 text-sm text-slate">No pending requests.</p>
            ) : (
              <ul className="divide-y divide-line">
                {pending.map((c) => (
                  <Row key={c.id} c={c}>
                    <Button variant="outline" size="sm" loading={reject.isPending} onClick={() => reject.mutate(c.id)}>
                      Reject
                    </Button>
                    <Button size="sm" onClick={() => setApproving(c)}>
                      Review & approve
                    </Button>
                  </Row>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader eyebrow="Access" title={`Active grants (${active.length})`} />
            {active.length === 0 ? (
              <p className="p-5 text-sm text-slate">No active grants.</p>
            ) : (
              <ul className="divide-y divide-line">
                {active.map((c) => (
                  <Row key={c.id} c={c}>
                    <Button variant="danger" size="sm" onClick={() => setRevoking(c)}>
                      Revoke access
                    </Button>
                  </Row>
                ))}
              </ul>
            )}
          </Card>
          {past.length > 0 && (
            <Card>
              <CardHeader eyebrow="History" title="Past requests" />
              <ul className="divide-y divide-line">
                {past.map((c) => (
                  <Row key={c.id} c={c} />
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardBody className="text-[13px] text-slate">
              Revoking takes effect immediately: the next check by that recruiter is denied. Recruiters never see your
              documents, and a company confirming your offer does not receive your compensation.
            </CardBody>
          </Card>
        </div>
      )}
      <ApproveDialog c={approving} onClose={() => setApproving(null)} />
      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        danger
        title="Revoke access?"
        description="The recruiter will immediately lose access to the shared information."
        confirmLabel="Revoke access"
        loading={revoke.isPending}
        onConfirm={() => revoke.mutate(undefined)}
      />
    </>
  );
}
