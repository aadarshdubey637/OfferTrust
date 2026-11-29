"use client";

import { useState } from "react";
import type { AssistantCardData } from "@/components/assistant/cards";
import { ApiError, describeError } from "@/lib/api/client";
import { Assistant } from "@/lib/api/endpoints";

export type AssistantMessage = {
  role: "user" | "assistant";
  content: string;
  cards?: AssistantCardData[];
  mode?: string;
};
export type AssistantLanguage = "auto" | "en" | "hi";

/** Chat state for OfferBuddy: stateless history (last 10 turns), retry-friendly errors and rate-limit wording. */
export function useAssistantChat() {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<AssistantLanguage>("auto");
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    const history = messages.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setBusy(true);
    try {
      const r = await Assistant.chat({ message, history, conversation_id: conversationId, language: lang });
      setConversationId(r.conversation_id);
      setMessages((m) => [...m, { role: "assistant", content: r.reply, cards: r.cards, mode: r.mode }]);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 429
          ? "You're sending messages too quickly. Wait a minute and try again."
          : `${describeError(e)} Press Send to retry.`,
      );
      setInput(message);
      setMessages((m) => m.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  return { messages, input, setInput, busy, lang, setLang, error, send };
}
