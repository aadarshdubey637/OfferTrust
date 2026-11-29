"use client";

import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  HelpCircle,
  Languages,
  Loader2,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError, describeError } from "@/lib/api/client";
import { Assistant } from "@/lib/api/endpoints";
import type { Role } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; content: string; cards?: Record<string, unknown>[]; mode?: string };
type Lang = "auto" | "en" | "hi";

const CHIPS: Record<string, string[]> = {
  CANDIDATE: ["Check my offer status", "Why this verification result?", "Compare my offers", "Is this offer risky?"],
  HR: ["Why is this offer pending?", "Explain verification checks"],
  COMPANY_ADMIN: ["Why is this offer pending?", "Explain verification checks"],
  VERIFICATION_ADMIN: ["Explain verification checks"],
  SUPER_ADMIN: ["Explain verification checks"],
  PLACEMENT_COORDINATOR: [],
};
const ICON: Record<string, React.ReactNode> = {
  PASS: <CheckCircle2 className="h-4 w-4 text-ok" aria-label="Passed" />,
  FAIL: <XCircle className="h-4 w-4 text-bad" aria-label="Failed" />,
  WARN: <AlertTriangle className="h-4 w-4 text-warn" aria-label="Needs attention" />,
};

type Check = { type: string; label: string; result: string; result_text: string; reason: string };
type Row = Record<string, string | number | null>;

function Card({ c }: { c: Record<string, unknown> }) {
  if (c.type === "verification") {
    const checks = c.checks as Check[];
    return (
      <div className="mt-2 rounded-lg border border-line bg-white p-3">
        <p className="text-xs font-semibold text-ink">
          {String(c.offertrust_id)} · {String(c.verification_status).replace(/_/g, " ").toLowerCase()}
        </p>
        <ul className="mt-2 space-y-1.5">
          {checks.map((k) => (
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
  if (c.type === "offer_list") {
    const offers = c.offers as Row[];
    return (
      <ul className="mt-2 space-y-1.5">
        {offers.map((o) => (
          <li key={String(o.offer_id)} className="rounded-lg border border-line bg-white p-2.5 text-xs">
            <p className="font-semibold text-ink">
              {String(o.job_title)}{" "}
              <span className="font-normal text-slate">· {String(o.company ?? "company not linked")}</span>
            </p>
            <p className="text-slate">
              {String(o.offer_status).toLowerCase()} · {String(o.verification_status).replace(/_/g, " ").toLowerCase()}
            </p>
          </li>
        ))}
      </ul>
    );
  }
  if (c.type === "comparison") {
    const offers = c.offers as Row[];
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
            {offers.map((o) => (
              <tr key={String(o.offer_id)} className="border-t border-line">
                <td className="p-2 font-semibold text-ink">{String(o.job_title)}</td>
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
  return null;
}

export function AssistantWidget({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<Lang>("auto");
  const [cid, setCid] = useState<string | undefined>();
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy, open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setErr(null);
    const history = msgs.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setBusy(true);
    try {
      const r = await Assistant.chat({ message, history, conversation_id: cid, language: lang });
      setCid(r.conversation_id);
      setMsgs((m) => [...m, { role: "assistant", content: r.reply, cards: r.cards, mode: r.mode }]);
    } catch (e) {
      setErr(
        e instanceof ApiError && e.status === 429
          ? "You're sending messages too quickly. Wait a minute and try again."
          : `${describeError(e)} Press Send to retry.`,
      );
      setInput(message);
      setMsgs((m) => m.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  const chips = CHIPS[role] ?? [];
  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open OfferBuddy assistant"
          className="fixed bottom-5 right-5 z-40 flex h-14 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white shadow-pop hover:bg-brand-hover"
        >
          <Bot className="h-5 w-5" aria-hidden="true" /> <span className="hidden sm:inline">Ask OfferBuddy</span>
        </button>
      )}
      {open && (
        <section
          role="dialog"
          aria-label="OfferBuddy assistant"
          className="fixed inset-x-0 bottom-0 z-50 flex h-[min(640px,100dvh)] flex-col border border-line bg-white shadow-pop sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[400px] sm:rounded-card"
        >
          <header className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white">
                <Bot className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">OfferBuddy</p>
                <p className="text-xs text-slate">Read-only assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setLang((l) => (l === "hi" ? "en" : "hi"))}
                aria-label={`Language: ${lang === "hi" ? "Hindi" : lang === "en" ? "English" : "Auto"}. Click to switch`}
                className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate hover:bg-muted"
              >
                <Languages className="h-4 w-4" />
                {lang === "hi" ? "हिन्दी" : lang === "en" ? "English" : "Auto"}
              </button>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="rounded-lg p-1.5 text-slate hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-canvas p-4" aria-live="polite">
            {msgs.length === 0 && (
              <div className="rounded-card border border-line bg-white p-3 text-sm text-slate">
                <p className="font-semibold text-ink">Hi, I&apos;m OfferBuddy.</p>
                <p className="mt-1">
                  I explain your offers and verification results in plain language. I can read, but never change
                  anything.
                </p>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[92%] rounded-card px-3 py-2 text-sm",
                    m.role === "user" ? "bg-ink text-white" : "border border-line bg-white text-ink",
                  )}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.mode === "unavailable" && (
                    <p className="mt-1 text-xs text-warn-ink">AI replies are unavailable right now.</p>
                  )}
                  {m.cards?.map((c, j) => (
                    <Card key={j} c={c} />
                  ))}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-slate" role="status">
                <Loader2 className="h-4 w-4 animate-spin" /> OfferBuddy is typing…
              </div>
            )}
            <div ref={end} />
          </div>
          <div className="border-t border-line p-3">
            {chips.length > 0 && msgs.length === 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {chips.map((c) => (
                  <button
                    key={c}
                    onClick={() => send(c)}
                    className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink hover:bg-muted"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
            {err && (
              <p role="alert" className="mb-2 text-xs font-semibold text-bad">
                {err}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1000}
                placeholder="Ask about your offers…"
                aria-label="Message OfferBuddy"
                className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm placeholder:text-[#6b7a8d] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send"
                className="grid h-10 w-10 place-items-center rounded-lg bg-brand text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            <p className="mt-2 flex items-center gap-1 text-xs text-slate">
              <ShieldCheck className="h-3.5 w-3.5" /> AI assistant. Verify important details before acting.
            </p>
          </div>
        </section>
      )}
    </>
  );
}
