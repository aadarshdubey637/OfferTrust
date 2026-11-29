import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

export interface CaseSummary {
  summary: string;
  source: string;
  notice: string;
}

/** Advisory (AI or rule-based) case summary, generated on demand. */
export function SummaryCard({
  summary,
  loading,
  onGenerate,
}: {
  summary: CaseSummary | null;
  loading: boolean;
  onGenerate: () => void;
}) {
  return (
    <Card>
      <CardHeader eyebrow="Assistant" title="Advisory summary" description="AI or rule-based. Never a finding." />
      <CardBody>
        {summary ? (
          <>
            <p className="text-sm text-ink">{summary.summary}</p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate">
              <Bot className="h-3.5 w-3.5" /> {summary.source === "AI" ? "AI-generated" : "Rule-based"} ·{" "}
              {summary.notice}
            </p>
          </>
        ) : (
          <Button variant="outline" size="sm" loading={loading} onClick={onGenerate}>
            <Bot className="h-4 w-4" /> Generate summary
          </Button>
        )}
      </CardBody>
    </Card>
  );
}
