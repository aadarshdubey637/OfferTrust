import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import Link from "next/link";
import { formatMoney, titleCase } from "@/lib/format";

/** A structured card returned by the assistant. Shapes are validated loosely; unknown types render nothing. */
export type AssistantCardData = Record<string, unknown>;

type Check = { type: string; label: string; result: string; result_text: string; reason: string };
type Row = Record<string, string | number | null>;

const ICON: Record<string, React.ReactNode> = {
  PASS: <CheckCircle2 className="h-4 w-4 text-ok" aria-label="Passed" />,
  FAIL: <XCircle className="h-4 w-4 text-bad" aria-label="Failed" />,
  WARN: <AlertTriangle className="h-4 w-4 text-warn" aria-label="Needs attention" />,
};

const box = "mt-2 rounded-lg border border-line bg-white p-3";
const asArray = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** Only same-site paths are linkable; anything else is shown as plain text. */
const isInternalPath = (href: unknown): href is string =>
  typeof href === "string" && href.startsWith("/") && !href.startsWith("//");

function VerificationCard({ c }: { c: AssistantCardData }) {
  return (
    <div className={box}>
      <p className="text-xs font-semibold text-ink">
        {text(c.offertrust_id)} · {text(c.verification_status).replace(/_/g, " ").toLowerCase()}
      </p>
      <ul className="mt-2 space-y-1.5">
        {asArray<Check>(c.checks).map((k) => (
          <li key={k.type} className="flex gap-2 text-xs">
            <span className="mt-0.5 shrink-0">
              {ICON[k.result] ?? <HelpCircle className="h-4 w-4 text-slate" aria-label="Unknown" />}
            </span>
            <span>
              <span className="font-semibold text-ink">{k.label}: </span>
              <span className="text-slate">
                {k.result_text}. {k.reason}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OfferListCard({ c }: { c: AssistantCardData }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {asArray<Row>(c.offers).map((o) => (
        <li key={text(o.offer_id)} className="rounded-lg border border-line bg-white p-2.5 text-xs">
          <p className="font-semibold text-ink">
            {text(o.job_title)}{" "}
            <span className="font-normal text-slate">· {text(o.company) || "company not linked"}</span>
          </p>
          <p className="text-slate">
            {text(o.offer_status).toLowerCase()} · {text(o.verification_status).replace(/_/g, " ").toLowerCase()}
          </p>
        </li>
      ))}
    </ul>
  );
}

function ComparisonCard({ c }: { c: AssistantCardData }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-line bg-white">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="bg-muted text-slate">
            <th className="p-2">Offer</th>
            <th className="p-2">CTC</th>
            <th className="p-2">Variable</th>
          </tr>
        </thead>
        <tbody>
          {asArray<Row>(c.offers).map((o) => (
            <tr key={text(o.offer_id)} className="border-t border-line">
              <td className="p-2 font-semibold text-ink">{text(o.job_title)}</td>
              <td className="p-2">{formatMoney(o.annual_ctc as number, o.currency as string)}</td>
              <td className="p-2">
                {o.variable_share != null ? `${Math.round(Number(o.variable_share) * 100)}%` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Generic key/value summary of an offer; only scalar fields are shown. */
function OfferDetailCard({ c }: { c: AssistantCardData }) {
  const rows = Object.entries(c).filter(
    ([k, v]) => k !== "type" && k !== "offer_id" && (typeof v === "string" || typeof v === "number") && text(v),
  );
  if (rows.length === 0) return null;
  return (
    <dl className={`${box} space-y-1 text-xs`}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="text-slate">{titleCase(k)}</dt>
          <dd className="text-right font-medium text-ink">{text(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function ClausesCard({ c }: { c: AssistantCardData }) {
  const clauses = asArray<{ topic: string; status: string; summary: string; source_excerpt?: string }>(c.clauses);
  return (
    <div className={box}>
      <p className="text-xs font-semibold text-ink">Clauses in {text(c.offertrust_id) || "this offer"}</p>
      <ul className="mt-2 space-y-2">
        {clauses.map((k) => (
          <li key={k.topic} className="text-xs">
            <p className="font-semibold text-ink">
              {titleCase(k.topic)}{" "}
              <span className={k.status === "FOUND" ? "font-medium text-ok" : "font-medium text-slate"}>
                {k.status === "FOUND" ? "· Found" : "· Not found"}
              </span>
            </p>
            {k.summary && <p className="text-slate">{k.summary}</p>}
            {k.source_excerpt && (
              <blockquote className="mt-1 border-l-2 border-line pl-2 text-slate">{k.source_excerpt}</blockquote>
            )}
          </li>
        ))}
      </ul>
      {text(c.note) && <p className="mt-2 text-[11px] text-slate">{text(c.note)}</p>}
    </div>
  );
}

function InHandCard({ c }: { c: AssistantCardData }) {
  const cur = text(c.currency) || undefined;
  const money = (v: unknown) => (num(v) === null ? "—" : formatMoney(num(v) as number, cur));
  const rows: [string, unknown][] = [
    ["Annual CTC", c.annual_ctc],
    ["Estimated tax", c.annual_tax],
    ["Provident fund", c.annual_pf],
    ["Annual in hand", c.annual_in_hand],
  ];
  return (
    <div className={box}>
      <p className="text-xs text-slate">Estimated monthly in-hand</p>
      <p className="tabular text-xl font-semibold text-ink">{money(c.monthly_in_hand)}</p>
      <dl className="mt-2 space-y-1 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between">
            <dt className="text-slate">{k}</dt>
            <dd className="font-medium text-ink">{money(v)}</dd>
          </div>
        ))}
      </dl>
      {asArray<string>(c.assumptions).length > 0 && (
        <ul className="mt-2 list-disc pl-4 text-[11px] text-slate">
          {asArray<string>(c.assumptions).map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      {text(c.note) && <p className="mt-2 text-[11px] text-slate">{text(c.note)}</p>}
    </div>
  );
}

function PendingActionsCard({ c }: { c: AssistantCardData }) {
  const items = asArray<{ label: string; href?: string }>(c.items);
  if (items.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1.5">
      {items.map((i) => (
        <li key={i.label} className="rounded-lg border border-line bg-white p-2.5 text-xs">
          {isInternalPath(i.href) ? (
            <Link href={i.href} className="font-semibold text-brand">
              {i.label} →
            </Link>
          ) : (
            <span className="font-semibold text-ink">{i.label}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function ReportDraftCard({ c }: { c: AssistantCardData }) {
  return (
    <div className={box}>
      <p className="text-xs font-semibold text-ink">Draft report: {titleCase(text(c.category))}</p>
      <p className="mt-1 whitespace-pre-wrap text-xs text-slate">{text(c.description)}</p>
      {text(c.offer_reference) && <p className="mt-1 text-xs text-slate">Offer: {text(c.offer_reference)}</p>}
      {isInternalPath(c.href) && (
        <Link href={c.href} className="mt-2 inline-block text-xs font-semibold text-brand">
          Review and submit →
        </Link>
      )}
      <p className="mt-2 text-[11px] text-slate">Nothing has been sent. You decide whether to file it.</p>
    </div>
  );
}

const RENDERERS: Record<string, (p: { c: AssistantCardData }) => React.ReactNode> = {
  verification: VerificationCard,
  offer_list: OfferListCard,
  comparison: ComparisonCard,
  offer_detail: OfferDetailCard,
  clauses: ClausesCard,
  in_hand: InHandCard,
  pending_actions: PendingActionsCard,
  report_draft: ReportDraftCard,
};

/** Renders one assistant card by its `type`. Unknown types render nothing. All text is rendered as plain text. */
export function AssistantCard({ c }: { c: AssistantCardData }) {
  const Renderer = RENDERERS[text(c.type)];
  return Renderer ? <Renderer c={c} /> : null;
}
