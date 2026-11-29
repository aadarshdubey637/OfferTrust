"use client";

import { ErrorState, PageHeader } from "@/components/shared/page";
import { CreateOrganizationCard, OrgSummaryCard } from "@/components/shared/org-panels";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useActiveOrg } from "@/lib/hooks/org";

export default function OrganizationPage() {
  const { orgs, active, isLoading, error, refetch } = useActiveOrg();
  return (
    <>
      <PageHeader title="Organization" subtitle="The organization you verify and request consent on behalf of." />
      {isLoading ? (
        <Skeleton className="h-24" />
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : orgs.length === 0 ? (
        <CreateOrganizationCard onCreated={() => refetch()} />
      ) : (
        <div className="space-y-4">
          {orgs.map((o) => (
            <OrgSummaryCard
              key={o.id}
              name={o.display_name}
              legal={o.legal_name}
              domain={o.official_domain}
              status={o.verification_status}
              expires={o.verification_expires_at}
            />
          ))}
          {active && active.verification_status !== "VERIFIED" && (
            <p className="rounded-xl border border-[#efd9a8] bg-warn-soft p-4 text-sm text-warn-ink">
              Your organization is awaiting verification. Ask your company admin to complete verification under Company
              → Verification status.
            </p>
          )}
        </div>
      )}
    </>
  );
}
