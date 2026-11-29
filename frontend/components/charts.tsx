"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const CHART_COLORS = [
  "var(--color-brand)",
  "var(--color-info)",
  "var(--color-warn)",
  "var(--color-slate)",
  "var(--color-bad)",
  "var(--color-brand-dim)",
  "var(--color-navy-2)",
];
const STATUS_COLOR: Record<string, string> = {
  VERIFIED: "var(--color-brand)",
  PARTIALLY_VERIFIED: "var(--color-brand-muted)",
  PENDING: "var(--color-warn)",
  PROCESSING: "var(--color-info)",
  NEEDS_REVIEW: "var(--color-warn-mid)",
  ISSUER_CONFIRMATION_PENDING: "var(--color-warn-light)",
  EVIDENCE_REVIEW: "var(--color-warn-mid)",
  UNCONFIRMED: "var(--color-chart-neutral)",
  REJECTED: "var(--color-bad)",
  DISPUTED: "var(--color-bad-light)",
};

export function StackedPayChart({
  data,
  currency,
}: {
  data: { name: string; Fixed: number; Variable: number; Bonus: number }[];
  currency: string;
}) {
  const summary = data.map((d) => `${d.name}: fixed ${d.Fixed}, variable ${d.Variable}, bonus ${d.Bonus}`).join("; ");
  return (
    <figure aria-label={`Compensation breakdown by offer in ${currency}`}>
      <div className="h-72 w-full">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ left: 8, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-chart-grid)" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 12, fill: "var(--color-chart-axis)" }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 12, fill: "var(--color-chart-axis)" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(v % 100000 ? 1 : 0)}L` : String(v))}
            />
            <Tooltip
              formatter={(v) => Number(v).toLocaleString("en-IN")}
              cursor={{ fill: "var(--color-chart-cursor)" }}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Fixed" stackId="a" fill="var(--color-navy-2)" />
            <Bar dataKey="Variable" stackId="a" fill="var(--color-info)" />
            <Bar dataKey="Bonus" stackId="a" fill="var(--color-brand)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

export function CountBarChart({
  data,
  label,
  color = "var(--color-brand)",
  horizontal,
}: {
  data: { name: string; value: number }[];
  label: string;
  color?: string;
  horizontal?: boolean;
}) {
  const summary = data.map((d) => `${d.name}: ${d.value}`).join("; ");
  return (
    <figure aria-label={label}>
      <div style={{ height: horizontal ? Math.max(220, data.length * 34) : 280 }} className="w-full">
        <ResponsiveContainer>
          <BarChart
            data={data}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ left: horizontal ? 40 : 0, right: 12 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={!horizontal}
              horizontal={horizontal ? false : true}
              stroke="var(--color-chart-grid)"
            />
            {horizontal ? (
              <>
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: "var(--color-chart-axis)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 12, fill: "var(--color-chart-axis)" }}
                  axisLine={false}
                  tickLine={false}
                />
              </>
            ) : (
              <>
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "var(--color-chart-axis)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: "var(--color-chart-axis)" }}
                  axisLine={false}
                  tickLine={false}
                />
              </>
            )}
            <Tooltip cursor={{ fill: "var(--color-chart-cursor)" }} />
            <Bar dataKey="value" name="Offers" fill={color} radius={4} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

export function StatusDonut({ data, label }: { data: { name: string; value: number }[]; label: string }) {
  const total = data.reduce((a, b) => a + b.value, 0);
  const summary = data.map((d) => `${d.name}: ${d.value}`).join("; ");
  return (
    <figure aria-label={label}>
      <div className="relative h-64 w-full">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={62}
              outerRadius={92}
              paddingAngle={2}
              stroke="none"
            >
              {data.map((d, i) => (
                <Cell
                  key={d.name}
                  fill={STATUS_COLOR[d.name.toUpperCase().replace(/ /g, "_")] ?? CHART_COLORS[i % CHART_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-x-0 top-[92px] text-center">
          <p className="text-2xl font-semibold text-navy">{total}</p>
          <p className="text-xs text-slate">offers</p>
        </div>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
