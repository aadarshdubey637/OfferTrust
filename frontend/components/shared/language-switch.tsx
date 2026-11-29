"use client";

import { X } from "lucide-react";
import { useLanguage, useT, type Lang } from "@/lib/i18n/language-provider";
import { cn } from "@/lib/utils";

const OPTIONS: readonly (readonly [Lang, string, string])[] = [
  ["en", "EN", "English"],
  ["hi", "हिं", "हिंदी"],
];

/** Compact "EN | हिं" button group (public pages and the app top bar) (aria-pressed marks the active language). */
export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  const t = useT();
  return (
    <div
      role="group"
      aria-label={t.lang.label}
      className={cn("inline-flex items-center rounded-lg border border-line bg-white p-0.5 text-xs", className)}
    >
      {OPTIONS.map(([code, short, full]) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={full}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
          className={cn(
            "rounded-md px-2 py-1 font-semibold transition-colors",
            lang === code ? "bg-forest text-white" : "text-slate hover:bg-muted hover:text-ink",
          )}
        >
          {short}
        </button>
      ))}
    </div>
  );
}

/**
 * First-visit language chooser for the landing page: a small NON-modal card at the bottom-left.
 * Shown only after hydration when no choice is stored; choosing or closing stores a choice and hides it.
 */
export function LanguageChooser() {
  const { lang, stored, setLang } = useLanguage();
  if (stored !== null) return null;
  return (
    <aside
      aria-label="Choose your language · अपनी भाषा चुनें"
      className="fixed bottom-4 left-4 z-40 w-64 rounded-2xl border border-line bg-white p-4 text-ink shadow-pop"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold">
          <span lang="en">Choose your language</span> · <span lang="hi">अपनी भाषा चुनें</span>
        </p>
        <button
          type="button"
          aria-label="Close · बंद करें"
          onClick={() => setLang(lang)}
          className="-m-1 rounded p-1 text-slate hover:bg-muted hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {OPTIONS.map(([code, , full]) => (
          <button
            key={code}
            type="button"
            lang={code}
            onClick={() => setLang(code)}
            className="rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:border-brand hover:bg-brand-soft"
          >
            {full}
          </button>
        ))}
      </div>
    </aside>
  );
}
