import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Mono } from "@/components/ui/misc";
import type { Evidence } from "@/lib/api/types";
import { formatDateTime, titleCase } from "@/lib/format";

const KINDS = ["NOTE", "MESSAGE_TEXT", "URL", "SCREENSHOT_REFERENCE", "DOCUMENT_REFERENCE", "PAYMENT_REQUEST"];

export interface EvidenceDraft {
  kind: string;
  description: string;
  content: string;
}

/** Lists case evidence (optionally citable) and hosts the add-evidence form. */
export function EvidenceCard({
  evidence,
  canCite,
  picked,
  onPickedChange,
  draft,
  onDraftChange,
  adding,
  onAdd,
}: {
  evidence: Evidence[];
  canCite: boolean;
  picked: string[];
  onPickedChange: (picked: string[]) => void;
  draft: EvidenceDraft;
  onDraftChange: (draft: EvidenceDraft) => void;
  adding: boolean;
  onAdd: () => void;
}) {
  return (
    <Card>
      <CardHeader eyebrow="Case file" title={`Evidence (${evidence.length})`} />
      {evidence.length === 0 ? (
        <p className="p-5 text-sm text-slate">No evidence submitted yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {evidence.map((e) => (
            <li key={e.id} className="px-5 py-3.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-navy">{titleCase(e.kind)}</p>
                  <p className="text-[13px] text-slate">{e.description}</p>
                  {e.content && (
                    <pre className="mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-2 text-xs text-ink">
                      {e.content}
                    </pre>
                  )}
                  <p className="mt-1 text-[11px] text-slate">
                    {formatDateTime(e.created_at)}
                    {e.content_hash && (
                      <>
                        {" "}
                        · SHA-256 <Mono>{e.content_hash.slice(0, 10)}…</Mono>
                      </>
                    )}
                  </p>
                </div>
                {canCite && (
                  <label className="flex shrink-0 items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={picked.includes(e.id)}
                      onChange={(x) =>
                        onPickedChange(x.target.checked ? [...picked, e.id] : picked.filter((p) => p !== e.id))
                      }
                    />
                    Cite
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <CardBody className="border-t border-line">
        <p className="mb-2 text-[13px] font-medium text-ink">Add evidence</p>
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
          <Select
            value={draft.kind}
            onChange={(e) => onDraftChange({ ...draft, kind: e.target.value })}
            aria-label="Evidence type"
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {titleCase(k)}
              </option>
            ))}
          </Select>
          <Input
            value={draft.description}
            onChange={(e) => onDraftChange({ ...draft, description: e.target.value })}
            placeholder="Description"
            aria-label="Evidence description"
          />
        </div>
        <Textarea
          className="mt-3 min-h-16"
          value={draft.content}
          onChange={(e) => onDraftChange({ ...draft, content: e.target.value })}
          placeholder="Content (optional)"
          aria-label="Evidence content"
        />
        <Button className="mt-3" size="sm" disabled={draft.description.length < 3} loading={adding} onClick={onAdd}>
          Add evidence
        </Button>
      </CardBody>
    </Card>
  );
}
