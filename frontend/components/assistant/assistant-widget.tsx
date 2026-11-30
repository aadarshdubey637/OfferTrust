"use client";

import { Bot, Languages, Loader2, Send, ShieldCheck, X } from "lucide-react";
import { RichText } from "./rich-text";
import { useEffect, useRef, useState } from "react";
import { AssistantCard } from "@/components/assistant/cards";
import { useAssistantChat, type AssistantMessage } from "@/components/assistant/use-assistant-chat";
import type { Role } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const CHIPS: Record<string, string[]> = {
  CANDIDATE: [
    "What needs my attention?",
    "Check my offer status",
    "Estimate my in-hand pay",
    "Explain the clauses",
    "Is this offer risky?",
    "Compare my offers",
  ],
  HR: ["Why is this offer pending?", "Explain verification checks"],
  COMPANY_ADMIN: ["Why is this offer pending?", "Explain verification checks"],
  VERIFICATION_ADMIN: ["Explain verification checks"],
  SUPER_ADMIN: ["Explain verification checks"],
  PLACEMENT_COORDINATOR: [],
};

function MessageBubble({ m }: { m: AssistantMessage }) {
  return (
    <div className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[92%] rounded-card px-3 py-2 text-sm",
          m.role === "user" ? "bg-ink text-white" : "border border-line bg-white text-ink",
        )}
      >
        {m.role === "user" ? <p className="whitespace-pre-wrap">{m.content}</p> : <RichText text={m.content} />}
        {m.mode === "unavailable" && (
          <p className="mt-1 text-xs text-warn-ink">AI replies are unavailable right now.</p>
        )}
        {m.cards?.map((c, j) => (
          <AssistantCard key={j} c={c} />
        ))}
      </div>
    </div>
  );
}

function PanelHeader({ lang, onToggleLang, onClose }: { lang: string; onToggleLang: () => void; onClose: () => void }) {
  const langName = lang === "hi" ? "Hindi" : lang === "en" ? "English" : "Auto";
  return (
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
          onClick={onToggleLang}
          aria-label={`Language: ${langName}. Click to switch`}
          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate hover:bg-muted"
        >
          <Languages className="h-4 w-4" />
          {lang === "hi" ? "हिन्दी" : langName}
        </button>
        <button onClick={onClose} aria-label="Close assistant" className="rounded-lg p-1.5 text-slate hover:bg-muted">
          <X className="h-5 w-5" />
        </button>
      </div>
    </header>
  );
}

/** Floating OfferBuddy launcher and chat panel. Read-only: it can explain, never change anything. */
export function AssistantWidget({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const chat = useAssistantChat();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [chat.messages, chat.busy, open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);

  const chips = CHIPS[role] ?? [];
  return (
    <>
      {!open && (
        <button
          data-print-hide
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
          <PanelHeader
            lang={chat.lang}
            onToggleLang={() => chat.setLang((l) => (l === "hi" ? "en" : "hi"))}
            onClose={() => setOpen(false)}
          />
          <div className="flex-1 space-y-3 overflow-y-auto bg-canvas p-4" aria-live="polite">
            {chat.messages.length === 0 && (
              <div className="rounded-card border border-line bg-white p-3 text-sm text-slate">
                <p className="font-semibold text-ink">Hi, I&apos;m OfferBuddy.</p>
                <p className="mt-1">
                  I explain your offers and verification results in plain language. I can read, but never change
                  anything.
                </p>
              </div>
            )}
            {chat.messages.map((m, i) => (
              <MessageBubble key={i} m={m} />
            ))}
            {chat.busy && (
              <div className="flex items-center gap-2 text-xs text-slate" role="status">
                <Loader2 className="h-4 w-4 animate-spin" /> OfferBuddy is typing…
              </div>
            )}
            <div ref={end} />
          </div>
          <div className="border-t border-line p-3">
            {chips.length > 0 && chat.messages.length === 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {chips.map((c) => (
                  <button
                    key={c}
                    onClick={() => chat.send(c)}
                    className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink hover:bg-muted"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
            {chat.error && (
              <p role="alert" className="mb-2 text-xs font-semibold text-bad">
                {chat.error}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                chat.send(chat.input);
              }}
              className="flex gap-2"
            >
              <input
                value={chat.input}
                onChange={(e) => chat.setInput(e.target.value)}
                maxLength={1000}
                placeholder="Ask about your offers…"
                aria-label="Message OfferBuddy"
                className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm placeholder:text-placeholder focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
              <button
                type="submit"
                disabled={chat.busy || !chat.input.trim()}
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
