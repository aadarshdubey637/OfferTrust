import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import type { CaseDetail } from "@/lib/api/types";
import { formatDateTime, titleCase } from "@/lib/format";

/** Case timeline with an input for adding internal (unshared) notes. */
export function TimelineCard({
  timeline,
  note,
  onNoteChange,
  adding,
  onAdd,
}: {
  timeline: CaseDetail["timeline"];
  note: string;
  onNoteChange: (note: string) => void;
  adding: boolean;
  onAdd: () => void;
}) {
  return (
    <Card>
      <CardHeader eyebrow="Activity" title="Timeline & notes" />
      <CardBody>
        <ol className="relative space-y-4 border-l border-line pl-5">
          {timeline.map((t) => (
            <li key={t.id} className="relative">
              <span
                className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-white"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-navy">{titleCase(t.event_type)}</p>
              {t.note && <p className="text-[13px] text-slate">{t.note}</p>}
              <p className="text-xs text-slate">{formatDateTime(t.created_at)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex gap-2">
          <Input
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="Internal note (not shared)"
            aria-label="Internal note"
          />
          <Button variant="outline" disabled={note.length < 3} loading={adding} onClick={onAdd}>
            Add note
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
