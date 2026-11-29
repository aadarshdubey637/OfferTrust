import Link from "next/link";
import { ConsentRow } from "@/components/shared/interactive";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import type { Consent } from "@/lib/api/types";

/** "Who can see your data" card listing pending requests and active grants. */
export function ConsentCard({
  loading,
  consents,
  onApprove,
  onReject,
  onRevoke,
}: {
  loading: boolean;
  consents: Consent[];
  onApprove: (c: Consent) => void;
  onReject: (c: Consent) => void;
  onRevoke: (c: Consent) => void;
}) {
  return (
    <Card id="consent-section">
      <CardHeader
        title="Who can see your data"
        description="Requests and active access"
        action={
          <Link href="/candidate/consent" className="text-sm font-semibold text-brand">
            Manage
          </Link>
        }
      />
      {loading ? (
        <div className="p-5">
          <Skeleton className="h-20" />
        </div>
      ) : consents.length === 0 ? (
        <p className="p-5 text-sm text-slate">No one has asked to see your offers. You stay in control.</p>
      ) : (
        <ul className="divide-y divide-line">
          {consents.slice(0, 4).map((c) => (
            <ConsentRow key={c.id} c={c} onApprove={onApprove} onReject={onReject} onRevoke={onRevoke} />
          ))}
        </ul>
      )}
    </Card>
  );
}
