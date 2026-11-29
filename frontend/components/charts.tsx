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

export const CHART_COLORS = ["#0B6E5C", "#1D4ED8", "#B7791F", "#5B6B7F", "#B42318", "#7FA9A0", "#16253B"];
const STATUS_COLOR: Record<string, string> = {
  VERIFIED: "#0B6E5C",
  PARTIALLY_VERIFIED: "#7FB5A8",
  PENDING: "#B7791F",
  PROCESSING: "#1D4ED8",
  NEEDS_REVIEW: "#D6A24A",
  ISSUER_CONFIRMATION_PENDING: "#E3C07E",
  EVIDENCE_REVIEW: "#D6A24A",
  UNCONFIRMED: "#98A2B3",
  REJECTED: "#B42318",
  DISPUTED: "#D9786F",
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
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
            <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#667085" }} tickLine={false} axisLine={false} />
            <YAxis
              tick={{ fontSize: 12, fill: "#667085" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(v % 100000 ? 1 : 0)}L` : String(v))}
            />
            <Tooltip formatter={(v) => Number(v).toLocaleString("en-IN")} cursor={{ fill: "#F1F3F6" }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Fixed" stackId="a" fill="#16253B" />
            <Bar dataKey="Variable" stackId="a" fill="#1D4ED8" />
            <Bar dataKey="Bonus" stackId="a" fill="#0B6E5C" radius={[4, 4, 0, 0]} />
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
  color = "#0B6E5C",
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
              stroke="#E5E7EB"
            />
            {horizontal ? (
              <>
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: "#667085" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 12, fill: "#667085" }}
                  axisLine={false}
                  tickLine={false}
                />
              </>
            ) : (
              <>
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#667085" }} axisLine={false} tickLine={false} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: "#667085" }}
                  axisLine={false}
                  tickLine={false}
                />
              </>
            )}
            <Tooltip cursor={{ fill: "#F1F3F6" }} />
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
