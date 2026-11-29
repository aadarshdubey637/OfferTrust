"use client";

import { ErrorState, PageHeader } from "@/components/shared/page";
import { OrgVerificationPanel } from "@/components/shared/org-panels";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useActiveOrg } from "@/lib/hooks/org";
import { CreateOrganizationCard } from "@/components/shared/org-panels";

export default function Page() {
  const { active, isLoading, error, refetch } = useActiveOrg();
  return (
    <>
      <PageHeader
        title="Organization verification"
        subtitle="Verified organizations can issue offers, confirm candidate letters and verify credentials. Verification is reviewed by OfferTrust."
      />
      {isLoading ? (
        <Skeleton className="h-48" />
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : active ? (
        <OrgVerificationPanel orgId={active.id} canManage />
      ) : (
        <CreateOrganizationCard onCreated={() => refetch()} />
      )}
    </>
  );
}
