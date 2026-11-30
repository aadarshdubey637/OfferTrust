"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import type { Role } from "@/lib/api/types";
import { useAppT } from "@/lib/i18n/language-provider";
import { NAV, ROLE_HOME, navLabel, sectionLabel } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const GROUPS_KEY = "ot_nav_closed"; // which section titles are collapsed (non-sensitive)
const GROUP_LABEL = "mb-1.5 px-3 py-1 text-left text-[11px] font-bold uppercase tracking-[0.14em] text-eyebrow";

/** Role-aware, collapsible navigation (full or icon-rail mode). */
export function Sidebar({ role, onNavigate, rail = false }: { role: Role; onNavigate?: () => void; rail?: boolean }) {
  const path = usePathname();
  const t = useAppT();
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
  // The first, untitled section is the role's home group.
  const fallbackTitle = NAV[role].some((s) => s.title === "Workspace") ? "Overview" : "Workspace";
  return (
    <div className="glass-chrome flex h-full flex-col border-r border-white/60 text-ink">
      <div className={cn("flex h-[72px] shrink-0 items-center", rail ? "justify-center px-2" : "px-6")}>
        <Link href={ROLE_HOME[role]} aria-label="OfferTrust home" onClick={onNavigate}>
          {rail ? <LogoMark size={30} /> : <Logo serif />}
        </Link>
      </div>
      {!rail && <p className="px-6 pb-1 text-xs font-medium text-slate">{t.roles[role]}</p>}
      <nav
        aria-label="Primary"
        className={cn("scrollbar-hidden flex-1 overflow-y-auto pb-4 pt-2", rail ? "space-y-1 px-2" : "space-y-5 px-3")}
      >
        {NAV[role].map((s, i) => {
          const isClosed =
            !rail &&
            !!s.title &&
            closed.includes(s.title) &&
            !s.items.some((it) => path === it.href || path.startsWith(it.href + "/"));
          return (
            <div key={i}>
              {!s.title && !rail && <p className={GROUP_LABEL}>{sectionLabel(t, fallbackTitle)}</p>}
              {s.title && !rail && (
                <button
                  onClick={() => toggle(s.title!)}
                  aria-expanded={!isClosed}
                  className={cn(GROUP_LABEL, "flex w-full items-center justify-between rounded hover:text-ink")}
                >
                  {sectionLabel(t, s.title)}
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 transition-transform", isClosed && "-rotate-90")}
                    aria-hidden="true"
                  />
                </button>
              )}
              {rail && i > 0 && <hr className="my-1 border-white/70" />}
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
                          title={rail ? navLabel(t, it.label) : undefined}
                          aria-label={rail ? navLabel(t, it.label) : undefined}
                          className={cn(
                            "relative flex min-h-10 items-center gap-3 rounded-xl py-2 text-sm font-medium transition-colors",
                            rail ? "justify-center px-0" : "px-3",
                            active
                              ? "bg-nav-active/85 font-semibold text-nav-active-ink shadow-nav-glow ring-1 ring-white/70"
                              : "text-ink hover:bg-white/60",
                          )}
                        >
                          <it.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                          {!rail && navLabel(t, it.label)}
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
        <p className="border-t border-white/60 px-6 py-4 pr-14 text-xs leading-relaxed text-slate">
          {t.shell.sidebarNote}
        </p>
      )}
    </div>
  );
}
