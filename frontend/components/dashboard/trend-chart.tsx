"use client";

import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
}

/** Multi-series area chart for activity over time. A text summary is provided for screen readers. */
export function TrendChart({
  data,
  series,
  label,
  height = 240,
}: {
  data: Record<string, string | number>[];
  series: readonly TrendSeries[];
  label: string;
  height?: number;
}) {
  const summary = data
    .map((row) => `${row.name}: ${series.map((s) => `${s.label} ${row[s.key] ?? 0}`).join(", ")}`)
    .join("; ");
  return (
    <figure aria-label={label}>
      <div style={{ height }} className="w-full">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-chart-grid)" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 12, fill: "var(--color-slate)" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 12, fill: "var(--color-slate)" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip />
            {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
            {series.map((s) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                fill={s.color}
                fillOpacity={0.12}
                strokeWidth={2}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
