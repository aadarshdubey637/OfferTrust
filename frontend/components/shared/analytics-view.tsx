"use client";

import { BarChart3 } from "lucide-react";
import dynamic from "next/dynamic";
import { TrendsPanel } from "@/components/shared/trends-panel";
import { EmptyState, ErrorState, PageHeader } from "@/components/shared/page";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton, Table, Td, Th } from "@/components/ui/misc";
import { titleCase } from "@/lib/format";
import { useTransparency } from "@/lib/hooks/queries";

const load = <T extends keyof typeof import("@/components/charts")>(n: T) =>
  dynamic(() => import("@/components/charts").then((m) => m[n] as never), {
    ssr: false,
    loading: () => <Skeleton className="h-64" />,
  });
const StatusDonut = load("StatusDonut") as typeof import("@/components/charts").StatusDonut;
const CountBarChart = load("CountBarChart") as typeof import("@/components/charts").CountBarChart;

export function AnalyticsView({
  title,
  subtitle,
  coordinator,
}: {
  title: string;
  subtitle: string;
  coordinator?: boolean;
}) {
  const { data, isLoading, error, refetch } = useTransparency(coordinator);
  if (isLoading)
    return (
      <>
        <PageHeader title={title} subtitle={subtitle} />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </>
    );
  if (error || !data)
    return (
      <>
        <PageHeader title={title} subtitle={subtitle} />
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      </>
    );
  const total = Object.values(data.offers_by_verification_status).reduce((a, b) => a + b, 0);
  const ver = Object.entries(data.offers_by_verification_status).map(([k, v]) => ({ name: titleCase(k), value: v }));
  const life = Object.entries(data.offers_by_lifecycle_status).map(([k, v]) => ({ name: titleCase(k), value: v }));
  const byRole = data.verified_offers_by_company_and_role;
  const byCompany = Object.values(
    byRole.reduce<Record<string, { name: string; value: number }>>((acc, r) => {
      (acc[r.company] ??= { name: r.company, value: 0 }).value += r.verified_offers;
      return acc;
    }, {}),
  );
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <TrendsPanel />
      {total === 0 ? (
        <Card>
          <EmptyState
            icon={<BarChart3 className="h-6 w-6" />}
            title="No data yet"
            message="Charts appear once offers exist on the platform."
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Offers by verification status" />
            <CardBody>
              <StatusDonut data={ver} label="Offers by verification status" />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Offers by lifecycle status" />
            <CardBody>
              <CountBarChart data={life} label="Offers by lifecycle status" color="var(--color-chart-navy)" />
            </CardBody>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader
              title="Verified offers by company"
              description={`Aggregate counts only. Groups smaller than ${data.suppressed_groups_below} are hidden to protect individuals.`}
            />
            <CardBody>
              {byCompany.length === 0 ? (
                <p className="text-sm text-slate">No company has enough verified offers to display yet.</p>
              ) : (
                <CountBarChart
                  data={byCompany}
                  label="Verified offers by company"
                  color="var(--color-chart-green)"
                  horizontal
                />
              )}
            </CardBody>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title="Verified offers by company and role" />
            {byRole.length === 0 ? (
              <p className="p-5 text-sm text-slate">Nothing to show yet.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Company</Th>
                    <Th>Role</Th>
                    <Th>Verified offers</Th>
                  </tr>
                </thead>
                <tbody>
                  {byRole.map((r, i) => (
                    <tr key={i}>
                      <Td className="font-medium text-navy">{r.company}</Td>
                      <Td>{r.role}</Td>
                      <Td>{r.verified_offers}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
      <p className="mt-4 text-xs text-slate">
        Individual salaries and personal details are never shown here. Compensation ranges are available to candidates
        as k-anonymous benchmarks.
      </p>
    </>
  );
}
