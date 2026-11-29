import { CheckCircle2, ChevronRight } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useAppT } from "@/lib/i18n/language-provider";

export interface AttentionItem {
  key: string;
  icon: React.ReactNode;
  text: string;
  cta: string;
  onClick: () => void;
}

/** "What needs your attention" card listing actionable items for the candidate. */
export function AttentionCard({ loading, items }: { loading: boolean; items: AttentionItem[] }) {
  const t = useAppT().candidate.attention;
  return (
    <Card className="mb-6">
      <CardHeader title={t.title} />
      {loading ? (
        <div className="p-5">
          <Skeleton className="h-12" />
        </div>
      ) : items.length === 0 ? (
        <CardBody className="flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-ok" aria-hidden="true" />
          <p className="text-sm text-ink">{t.caughtUp}</p>
        </CardBody>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((a) => (
            <li key={a.key}>
              <button
                onClick={a.onClick}
                className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-surface-soft"
              >
                <span className="flex items-center gap-3 text-sm text-ink">
                  <span
                    className="grid h-8 w-8 place-items-center rounded-lg bg-warn-soft text-warn-ink"
                    aria-hidden="true"
                  >
                    {a.icon}
                  </span>
                  {a.text}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand">
                  {a.cta}
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
