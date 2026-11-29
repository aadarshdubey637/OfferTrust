"use client";

import { useQuery } from "@tanstack/react-query";
import { Scale } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/page";
import { VerificationBadge } from "@/components/shared/status";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { Skeleton, Table, Td, Th } from "@/components/ui/misc";
import { Analytics } from "@/lib/api/endpoints";
import { formatMoney } from "@/lib/format";

const StackedPayChart = dynamic(() => import("@/components/charts").then((m) => m.StackedPayChart), {
  ssr: false,
  loading: () => <Skeleton className="h-72" />,
});

export default function ComparePage() {
  const cmp = useQuery({ queryKey: ["comparison"], queryFn: () => Analytics.comparison() });
  const [form, setForm] = useState({ job_title: "", currency: "INR", location: "" });
  const [submitted, setSubmitted] = useState<typeof form | null>(null);
  const bench = useQuery({
    queryKey: ["benchmark", submitted],
    queryFn: () => Analytics.benchmark({ ...submitted! }),
    enabled: !!submitted,
  });
  const offers = cmp.data?.offers ?? [];
  const cur = cmp.data?.currencies[0] ?? "INR";
  const chart = offers
    .filter((o) => (o.currency ?? "INR") === cur)
    .map((o) => ({
      name: o.job_title.slice(0, 18),
      Fixed: o.fixed_compensation ?? 0,
      Variable: o.variable_compensation ?? 0,
      Bonus: o.bonus ?? 0,
    }));

  return (
    <>
      <PageHeader
        title="Compare your offers"
        subtitle="Your own compensation, side by side — computed from the offers you hold. Offers are compared only within the same currency."
      />
      <Card>
        <CardHeader eyebrow="Side by side" title="Compensation comparison" />
        {cmp.isLoading ? (
          <TableSkeleton rows={3} />
        ) : cmp.error ? (
          <ErrorState error={cmp.error} onRetry={() => cmp.refetch()} compact />
        ) : offers.length === 0 ? (
          <EmptyState
            icon={<Scale className="h-6 w-6" />}
            title="Nothing to compare yet"
            message="Offers with compensation details will appear here."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Offer</Th>
                  <Th>Annual CTC</Th>
                  <Th>Fixed</Th>
                  <Th>Variable</Th>
                  <Th>Variable share</Th>
                  <Th>vs. highest</Th>
                  <Th>Verification</Th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.offer_id}>
                    <Td className="font-medium text-navy">
                      {o.job_title}
                      <span className="block font-mono text-[11px] font-normal text-slate">{o.offertrust_id}</span>
                    </Td>
                    <Td className="font-semibold">{formatMoney(o.annual_ctc, o.currency)}</Td>
                    <Td>{formatMoney(o.fixed_compensation, o.currency)}</Td>
                    <Td>{formatMoney(o.variable_compensation, o.currency)}</Td>
                    <Td>{o.variable_share_of_ctc !== null ? `${Math.round(o.variable_share_of_ctc * 100)}%` : "—"}</Td>
                    <Td>
                      {o.rank_in_currency === 1 ? (
                        <span className="font-medium text-ok">Highest</span>
                      ) : o.delta_vs_highest !== undefined ? (
                        formatMoney(o.delta_vs_highest, o.currency)
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td>
                      <VerificationBadge status={o.verification_status} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {chart.length > 0 && (
              <CardBody className="border-t border-line">
                <p className="mb-2 text-[13px] font-medium text-slate">Pay structure ({cur})</p>
                <StackedPayChart data={chart} currency={cur} />
              </CardBody>
            )}
            <p className="border-t border-line px-5 py-3 text-xs text-slate">{cmp.data?.note}</p>
          </>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader
          eyebrow="Benchmark"
          title="Market benchmark"
          description="Anonymous ranges from VERIFIED offers only. Hidden when fewer than 5 offers match, to protect privacy."
        />
        <CardBody>
          <form
            className="grid gap-4 sm:grid-cols-[1.5fr_100px_1fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (form.job_title.length >= 3) setSubmitted(form);
            }}
          >
            <Field label="Job title" htmlFor="bt">
              <Input
                id="bt"
                value={form.job_title}
                onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                placeholder="e.g. Software Engineer"
              />
            </Field>
            <Field label="Currency" htmlFor="bc">
              <Input
                id="bc"
                maxLength={3}
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
              />
            </Field>
            <Field label="Location (optional)" htmlFor="bl">
              <Input id="bl" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </Field>
            <Button type="submit" disabled={form.job_title.length < 3 || form.currency.length !== 3}>
              Look up
            </Button>
          </form>
          {bench.isFetching && <Skeleton className="mt-5 h-20" />}
          {bench.error && <ErrorState error={bench.error} compact />}
          {bench.data &&
            !bench.isFetching &&
            (bench.data.suppressed ? (
              <p className="mt-5 rounded-lg bg-muted p-4 text-sm text-slate">{bench.data.reason}</p>
            ) : (
              <dl className="mt-5 grid grid-cols-3 gap-3">
                {[
                  ["25th percentile", bench.data.p25],
                  ["Median", bench.data.median],
                  ["75th percentile", bench.data.p75],
                ].map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-muted p-4">
                    <dt className="text-xs text-slate">{k}</dt>
                    <dd className="mt-1 text-lg font-semibold text-navy">
                      {formatMoney(v as number, bench.data!.currency)}
                    </dd>
                  </div>
                ))}
                <p className="col-span-3 text-xs text-slate">Based on {bench.data.sample_size} verified offers.</p>
              </dl>
            ))}
        </CardBody>
      </Card>
    </>
  );
}
