import { Fragment, type ReactNode } from "react";

/** Split "**bold**" spans into React nodes. Text stays text: nothing is parsed as HTML. */
export function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

type Block = { kind: "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;

/** Group assistant text into paragraphs and bullet/numbered lists (a tiny, safe markdown subset). */
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.replace(/^#{1,6}\s+/, "").trimEnd();
    const kind = BULLET.test(line) ? "ul" : NUMBERED.test(line) ? "ol" : null;
    const last = blocks[blocks.length - 1];
    if (kind) {
      const item = line.replace(kind === "ul" ? BULLET : NUMBERED, "");
      if (last && last.kind === kind) last.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (line.trim()) {
      if (last && last.kind === "p") last.text += `\n${line}`;
      else blocks.push({ kind: "p", text: line });
    } else if (last && last.kind === "p") {
      blocks.push({ kind: "p", text: "" });
    }
  }
  return blocks.filter((b) => b.kind !== "p" || b.text.trim());
}

/** Readable assistant reply: paragraphs, lists and bold, rendered as plain React text (XSS-safe). */
export function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-2 leading-relaxed">
      {toBlocks(text).map((b, i) => {
        if (b.kind === "p")
          return (
            <p key={i} className="whitespace-pre-wrap">
              {renderInline(b.text)}
            </p>
          );
        const List = b.kind === "ul" ? "ul" : "ol";
        return (
          <List key={i} className={b.kind === "ul" ? "list-disc space-y-1 pl-5" : "list-decimal space-y-1 pl-5"}>
            {b.items.map((it, j) => (
              <li key={j}>{renderInline(it)}</li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
