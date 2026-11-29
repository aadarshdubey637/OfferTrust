import { Card, CardHeader } from "@/components/ui/card";
import { Pill } from "@/components/ui/misc";
import type { Appeal } from "@/lib/api/types";
import { titleCase } from "@/lib/format";

/** Lists appeals lodged against the case decision. */
export function AppealsCard({ appeals }: { appeals: Appeal[] }) {
  return (
    <Card>
      <CardHeader eyebrow="Due process" title="Appeals" />
      <ul className="divide-y divide-line">
        {appeals.map((a) => (
          <li key={a.id} className="space-y-1 px-5 py-3.5 text-sm">
            <Pill tone={a.status === "OVERTURNED" ? "ok" : a.status === "UPHELD" ? "bad" : "warn"}>
              {titleCase(a.status)}
            </Pill>
            <p className="text-[13px] text-ink">{a.grounds}</p>
            {a.decision_reason && <p className="text-xs text-slate">Reviewer: {a.decision_reason}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
