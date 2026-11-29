"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/page";
import { ConfirmDialog, CredentialCard } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/misc";
import { Credentials } from "@/lib/api/endpoints";
import type { CredentialSummary } from "@/lib/api/types";
import { useAction, useCredentials } from "@/lib/hooks/queries";

function Item({ c, onRevoke }: { c: CredentialSummary; onRevoke: (c: CredentialSummary) => void }) {
  const pub = useQuery({
    queryKey: ["public-credential", c.credential_id],
    queryFn: () => Credentials.publicGet(c.credential_id),
  });
  return (
    <div className="space-y-3">
      {pub.isLoading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : pub.error ? (
        <Card>
          <ErrorState error={pub.error} onRetry={() => pub.refetch()} compact />
        </Card>
      ) : (
        <CredentialCard cred={pub.data!} compact />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
        <span className="text-slate">
          For <span className="font-medium text-ink">{c.job_title}</span> · {c.offertrust_id}
        </span>
        <div className="flex gap-2">
          <Link href={`/verify/${c.credential_id}`} target="_blank" className={LinkButtonClass("outline", "sm")}>
            <ExternalLink className="h-3.5 w-3.5" /> Public page
          </Link>
          {c.credential_status === "ACTIVE" && (
            <Button size="sm" variant="outline" onClick={() => onRevoke(c)}>
              Revoke
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function CredentialsView({ title, subtitle }: { title: string; subtitle: string }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useCredentials({ limit: 50 });
  const [target, setTarget] = useState<CredentialSummary | null>(null);
  const [code, setCode] = useState("CANDIDATE_REQUEST");
  const [reason, setReason] = useState("");
  const revoke = useAction(
    () => Credentials.revoke(target!.credential_id, { reason_code: code, reason: reason || undefined }),
    {
      success: "Credential revoked",
      onSuccess: () => {
        setTarget(null);
        setReason("");
        qc.invalidateQueries({ queryKey: ["credentials"] });
        qc.invalidateQueries({ queryKey: ["public-credential"] });
      },
    },
  );
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {isLoading ? (
        <Card>
          <TableSkeleton rows={3} />
        </Card>
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : data!.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="No credentials yet"
            message="A Verification Passport is created once an offer is verified by its issuer. Open a verified offer and choose Generate credential."
            action={
              <Link href="/candidate/offers" className={LinkButtonClass("primary", "sm")}>
                View offers
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-8 xl:grid-cols-2">
          {data!.items.map((c) => (
            <Item key={c.credential_id} c={c} onRevoke={setTarget} />
          ))}
        </div>
      )}
      <ConfirmDialog
        open={!!target}
        onClose={() => setTarget(null)}
        danger
        title="Revoke this credential?"
        description="Anyone checking it will immediately see that it is revoked. This can't be undone, but you may issue a new credential later if the offer remains eligible."
        confirmLabel="Revoke credential"
        loading={revoke.isPending}
        onConfirm={() => revoke.mutate(undefined)}
      >
        <div className="space-y-3">
          <Field label="Reason">
            <Select value={code} onChange={(e) => setCode(e.target.value)}>
              <option value="CANDIDATE_REQUEST">I no longer want to share it</option>
              <option value="ISSUER_REQUEST">Issuer request</option>
              <option value="ERROR">Issued in error</option>
              <option value="OTHER">Other</option>
            </Select>
          </Field>
          <Field label="Note (optional)">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </Field>
        </div>
      </ConfirmDialog>
    </>
  );
}
