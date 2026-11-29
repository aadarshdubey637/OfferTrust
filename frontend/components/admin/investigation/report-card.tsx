import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Mono } from "@/components/ui/misc";
import type { FraudReport } from "@/lib/api/types";

/** Shows the original fraud report text and the reported entity/offer. */
export function ReportCard({ report, offerTrustId }: { report: FraudReport; offerTrustId: string | undefined }) {
  return (
    <Card>
      <CardHeader eyebrow="Origin" title="Report" />
      <CardBody className="space-y-2 text-sm">
        <p className="whitespace-pre-wrap text-ink">{report.description}</p>
        <p className="text-xs text-slate">
          Reported entity: {report.reported_entity_label ?? "—"}{" "}
          {report.reported_offer_id && (
            <>
              · offer <Mono>{offerTrustId ?? "…"}</Mono>
            </>
          )}
        </p>
      </CardBody>
    </Card>
  );
}
