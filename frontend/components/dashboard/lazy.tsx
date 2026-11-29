"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/misc";

const fallback = () => <Skeleton className="h-56" />;

/** Recharts widgets are code-split so dashboards paint before the chart library loads. */
export const TrendChart = dynamic(() => import("@/components/dashboard/trend-chart").then((m) => m.TrendChart), {
  ssr: false,
  loading: fallback,
});
export const CountBarChart = dynamic(() => import("@/components/charts").then((m) => m.CountBarChart), {
  ssr: false,
  loading: fallback,
});
export const StatusDonut = dynamic(() => import("@/components/charts").then((m) => m.StatusDonut), {
  ssr: false,
  loading: fallback,
});
