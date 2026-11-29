"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";

const CountBarChart = dynamic(() => import("@/components/charts").then((m) => m.CountBarChart), {
  ssr: false,
  loading: () => <Skeleton className="h-56" />,
});

/** Annual CTC bar chart comparing the candidate's offers. */
export function CompareCard({ data }: { data: { name: string; value: number }[] }) {
  return (
    <Card>
      <CardHeader
        title="Compare your offers"
        description="Annual CTC"
        action={
          <Link href="/candidate/compare" className="text-sm font-semibold text-brand">
            Compare and benchmarks
          </Link>
        }
      />
      <CardBody>
        <CountBarChart data={data} label="Annual CTC per offer" />
      </CardBody>
    </Card>
  );
}
