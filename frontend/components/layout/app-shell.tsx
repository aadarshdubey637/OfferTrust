"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { CommandPalette } from "@/components/layout/command-palette";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { NotificationMenu } from "@/components/layout/notification-menu";
import { ErrorState } from "@/components/shared/page";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import type { Role } from "@/lib/api/types";
import { useActiveOrg } from "@/lib/hooks/org";
import { useMe, useProfile } from "@/lib/hooks/queries";
import { NAV, ROLE_HOME, ROLE_LABEL } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const GROUPS_KEY = "ot_nav_closed"; // which section titles are collapsed (non-sensitive)
const RAIL_KEY = "ot_nav_rail";

function Sidebar({ role, onNavigate, rail = false }: { role: Role; onNavigate?: () => void; rail?: boolean }) {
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
      {!rail && <p className="px-5 pb-1 pt-4 text-xs font-semibold text-[#9fb0c4]">{ROLE_LABEL[role]} workspace</p>}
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
                  className="mb-1 flex w-full items-center justify-between rounded px-3 py-1 text-xs font-semibold text-[#8ea0b6] hover:text-white"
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
                            active ? "bg-[#22344d] text-white" : "text-[#c3cedb] hover:bg-[#1a2a42] hover:text-white",
                          )}
                        >
                          {active && (
                            <span
                              className="absolute left-0 top-2 h-6 w-[3px] rounded-r bg-[#4fc3a8]"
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
        <p className="border-t border-white/10 px-5 py-3 text-xs leading-relaxed text-[#9fb0c4]">
          Verification is based on evidence. Unverified never means fake.
        </p>
      )}
    </div>
  );
}

function OrgSwitcher() {
  const { orgs, active, setActive } = useActiveOrg();
  if (!active) return null;
  return (
    <label className="flex h-10 max-w-[9.5rem] items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm sm:max-w-none">
      <Building2 className="h-4 w-4 text-slate" aria-hidden="true" />
      <span className="sr-only">Active organization</span>
      {orgs.length > 1 ? (
        <select
          value={active.id}
          onChange={(e) => setActive(e.target.value)}
          className="max-w-28 bg-transparent font-medium text-ink focus:outline-none sm:max-w-40"
        >
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.display_name}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-24 truncate font-medium text-ink sm:max-w-40">{active.display_name}</span>
      )}
    </label>
  );
}

function UserMenu({ role, email }: { role: Role; email: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const name = profile?.full_name || email.split("@")[0];
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    qc.clear();
    router.replace("/login");
  }
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-muted"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-navy text-xs font-semibold text-white">
          {name.slice(0, 2).toUpperCase()}
        </span>
        <ChevronDown className="hidden h-4 w-4 text-slate sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-card border border-line bg-white p-1 shadow-pop">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <p className="truncate text-xs text-slate">{email}</p>
            <p className="mt-1.5 inline-block rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-ink">
              {ROLE_LABEL[role]}
            </p>
          </div>
          <Link
            href="/account/profile"
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm hover:bg-muted"
          >
            Profile & settings
          </Link>
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-bad hover:bg-bad-soft"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function SearchButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      aria-label="Search (Ctrl+K)"
      className="relative hidden h-10 w-full max-w-md flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3 text-left text-sm text-slate hover:border-[#c9d2de] sm:flex"
    >
      <Search className="h-4 w-4" aria-hidden="true" /> <span className="flex-1">Search offers, pages, actions…</span>
      <kbd className="rounded border border-line px-1.5 text-xs">Ctrl K</kbd>
    </button>
  );
}

export function AppShell({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { data: me, isLoading, error, refetch } = useMe();
  const path = usePathname();
  const [palette, setPalette] = useState(false);
  const [rail, setRail] = useState<boolean>(() =>
    typeof window === "undefined" ? false : localStorage.getItem(RAIL_KEY) === "1",
  );
  const toggleRail = () =>
    setRail((r) => {
      localStorage.setItem(RAIL_KEY, r ? "0" : "1");
      return !r;
    });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === path; // closes automatically on navigation
  const setDrawer = (open: boolean) => setDrawerPath(open ? path : null);
  useEffect(() => {
    if (!drawer) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setDrawerPath(null);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [drawer]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen">
        <div className="hidden w-64 bg-navy lg:block" />
        <div className="flex-1 space-y-4 p-8">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }
  if (error || !me)
    return (
      <div className="grid min-h-screen place-items-center">
        <ErrorState error={error} onRetry={() => refetch()} />
      </div>
    );
  if (!allow.includes(me.role)) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="max-w-md text-center">
          <Logo className="mb-6" />
          <h1 className="text-xl font-semibold text-navy">This area isn&apos;t available for your role</h1>
          <p className="mt-2 text-sm text-slate">
            You&apos;re signed in as {ROLE_LABEL[me.role]}. Pages here are for{" "}
            {allow.map((r) => ROLE_LABEL[r]).join(" / ")}.
          </p>
          <Link href={ROLE_HOME[me.role]} className={LinkButtonClass("primary", "md", "mt-5")}>
            Go to my workspace
          </Link>
        </div>
      </div>
    );
  }
  const showOrg = me.role === "HR" || me.role === "COMPANY_ADMIN";
  return (
    <div className={cn("app-canvas min-h-screen transition-[padding] duration-200", rail ? "lg:pl-16" : "lg:pl-64")}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 lg:block",
          rail ? "w-16" : "w-64",
        )}
      >
        <Sidebar role={me.role} rail={rail} />
        <button
          onClick={toggleRail}
          aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
          title={rail ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute bottom-3 right-3 grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20"
        >
          {rail ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </aside>
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-navy/50 lg:hidden"
              onClick={() => setDrawer(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "tween", duration: 0.2 }}
              className="fixed inset-y-0 left-0 z-50 w-72 lg:hidden"
              aria-label="Navigation drawer"
            >
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close navigation"
                className="absolute right-3 top-4 z-10 rounded-md p-1 text-white/70 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
              <Sidebar role={me.role} onNavigate={() => setDrawer(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 sm:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={() => setDrawer(true)}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <SearchButton onOpen={() => setPalette(true)} />
        <Button variant="ghost" size="icon" className="sm:hidden" onClick={() => setPalette(true)} aria-label="Search">
          <Search className="h-5 w-5" />
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {showOrg && <OrgSwitcher />}
          <NotificationMenu role={me.role} />
          <UserMenu role={me.role} email={me.email} />
        </div>
      </header>
      <motion.main
        id="main"
        key={path}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8"
      >
        {children}
      </motion.main>
      <AssistantWidget role={me.role} />
      <CommandPalette role={me.role} open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}
