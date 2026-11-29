"use client";

import { AnalyticsView } from "@/components/shared/analytics-view";

export default function Page() {
  return (
    <AnalyticsView
      coordinator
      title="Placement overview"
      subtitle="Offers from participating companies, verification progress and role distribution. Aggregates only — no candidate details."
    />
  );
}
