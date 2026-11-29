"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { en, type Dict } from "./en";
import { hi } from "./hi";
import { appEn, type AppDict } from "./app-en";
import { appHi } from "./app-hi";

/** Supported UI languages (public pages, app shell and the four dashboards). */
export type Lang = "en" | "hi";

/** localStorage key holding the visitor's explicit choice. */
export const LANG_KEY = "ot_lang";
const EVENT = "ot-lang-change";
const DICTS: Record<Lang, Dict> = { en, hi };
const APP_DICTS: Record<Lang, AppDict> = { en: appEn, hi: appHi };

/**
 * Stored choice: a language, `null` when the visitor never chose, `undefined` on the server/hydration pass
 * (so the first paint is always English and matches the server HTML).
 */
type Stored = Lang | null | undefined;

function read(): Stored {
  try {
    const v = window.localStorage.getItem(LANG_KEY);
    return v === "en" || v === "hi" ? v : null;
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** Persist a language choice and notify every subscriber in this tab. */
export function storeLang(lang: Lang) {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // storage blocked (private mode): the choice cannot persist; subscribers still re-read
  }
  window.dispatchEvent(new Event(EVENT));
}

type Ctx = { lang: Lang; stored: Stored; setLang: (l: Lang) => void };
const LanguageContext = createContext<Ctx | null>(null);

/**
 * Single app-wide language context (mounted once in `components/providers.tsx`).
 * Reads the stored choice after hydration (no mismatch), and mirrors it on `<html lang>`.
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const stored = useSyncExternalStore(subscribe, read, () => undefined);
  const lang: Lang = stored === "hi" ? "hi" : "en";
  const setLang = useCallback((l: Lang) => storeLang(l), []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo(() => ({ lang, stored, setLang }), [lang, stored, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** Current language, stored choice and setter. Outside a provider it reports English. */
export function useLanguage(): Ctx {
  return useContext(LanguageContext) ?? { lang: "en", stored: null, setLang: storeLang };
}

/** Dictionary for the current language (English outside a `LanguageProvider`). */
export function useT(): Dict {
  return DICTS[useLanguage().lang];
}

/** Signed-in app dictionary (shell, badges, common states, dashboards) for the current language. */
export function useAppT(): AppDict {
  return APP_DICTS[useLanguage().lang];
}
