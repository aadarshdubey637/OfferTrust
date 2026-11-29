"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import type { Role } from "@/lib/api/types";
import { NAV, ROLE_HOME, ROLE_LABEL } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const GROUPS_KEY = "ot_nav_closed"; // which section titles are collapsed (non-sensitive)

/** Role-aware, collapsible navigation (full or icon-rail mode). */
export function Sidebar({ role, onNavigate, rail = false }: { role: Role; onNavigate?: () => void; rail?: boolean }) {
  const path = usePathname();
  const [closed, setClosed] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem(GROUPS_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const toggle = (t: string) =>
    setClosed((c) => {
      const n = c.includes(t) ? c.filter((x) => x !== t) : [...c, t];
      localStorage.setItem(GROUPS_KEY, JSON.stringify(n));
      return n;
    });
  return (
    <div className="flex h-full flex-col bg-navy text-white">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-white/10",
          rail ? "justify-center px-2" : "px-5",
        )}
      >
        <Link href={ROLE_HOME[role]} aria-label="OfferTrust home" onClick={onNavigate}>
          {rail ? <LogoMark size={30} /> : <Logo dark />}
        </Link>
      </div>
      {!rail && <p className="px-5 pb-1 pt-4 text-xs font-semibold text-navy-text">{ROLE_LABEL[role]} workspace</p>}
      <nav
        aria-label="Primary"
        className={cn("flex-1 overflow-y-auto pb-4 pt-2", rail ? "space-y-1 px-2" : "space-y-3 px-3")}
      >
        {NAV[role].map((s, i) => {
          const isClosed =
            !rail &&
            !!s.title &&
            closed.includes(s.title) &&
            !s.items.some((it) => path === it.href || path.startsWith(it.href + "/"));
          return (
            <div key={i}>
              {s.title && !rail && (
                <button
                  onClick={() => toggle(s.title!)}
                  aria-expanded={!isClosed}
                  className="mb-1 flex w-full items-center justify-between rounded px-3 py-1 text-xs font-semibold text-navy-text-muted hover:text-white"
                >
                  {s.title}
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 transition-transform", isClosed && "-rotate-90")}
                    aria-hidden="true"
                  />
                </button>
              )}
              {rail && i > 0 && <hr className="my-1 border-white/10" />}
              {!isClosed && (
                <ul className="space-y-0.5">
                  {s.items.map((it) => {
                    const active =
                      path === it.href ||
                      (it.href !== ROLE_HOME[role] &&
                        path.startsWith(it.href + "/") &&
                        !s.items.some((o) => o !== it && o.href.length > it.href.length && path.startsWith(o.href)));
                    return (
                      <li key={it.href}>
                        <Link
                          href={it.href}
                          onClick={onNavigate}
                          aria-current={active ? "page" : undefined}
                          title={rail ? it.label : undefined}
                          aria-label={rail ? it.label : undefined}
                          className={cn(
                            "relative flex min-h-10 items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors",
                            rail ? "justify-center px-0" : "px-3",
                            active
                              ? "bg-navy-3 text-white"
                              : "text-navy-text-strong hover:bg-navy-hover hover:text-white",
                          )}
                        >
                          {active && (
                            <span
                              className="absolute left-0 top-2 h-6 w-[3px] rounded-r bg-brand-glow"
                              aria-hidden="true"
                            />
                          )}
                          <it.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                          {!rail && it.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
      {!rail && (
        <p className="border-t border-white/10 px-5 py-3 text-xs leading-relaxed text-navy-text">
          Verification is based on evidence. Unverified never means fake.
        </p>
      )}
    </div>
  );
}
