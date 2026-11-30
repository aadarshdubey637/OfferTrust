"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { CommandPalette } from "@/components/layout/command-palette";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { NotificationMenu } from "@/components/layout/notification-menu";
import { ErrorState } from "@/components/shared/page";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import type { Role } from "@/lib/api/types";
import { useMe } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";
import { ROLE_HOME } from "@/lib/navigation";
import { LanguageToggle } from "@/components/shared/language-switch";
import { cn } from "@/lib/utils";
import { Sidebar } from "@/components/layout/sidebar";
import { OrgSwitcher, UserMenu, SearchButton } from "@/components/layout/shell-controls";

const RAIL_KEY = "ot_nav_rail";

export function AppShell({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { data: me, isLoading, error, refetch } = useMe();
  const path = usePathname();
  const t = useAppT();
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
        <div className="hidden w-64 border-r border-line bg-sidebar lg:block" />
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
          <h1 className="font-display text-2xl text-ink">{t.shell.wrongRoleTitle}</h1>
          <p className="mt-2 text-sm text-slate">
            {t.shell.wrongRole(t.roles[me.role], allow.map((r) => t.roles[r]).join(" / "))}
          </p>
          <Link href={ROLE_HOME[me.role]} className={LinkButtonClass("primary", "md", "mt-5")}>
            {t.shell.goHome}
          </Link>
        </div>
      </div>
    );
  }
  const showOrg = me.role === "HR" || me.role === "COMPANY_ADMIN";
  return (
    <div
      className={cn(
        "app-canvas app-main min-h-screen transition-[padding] duration-200",
        rail ? "lg:pl-16" : "lg:pl-64",
      )}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2"
      >
        {t.shell.skip}
      </a>
      <aside
        data-print-hide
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
          className="absolute bottom-3 right-3 grid h-8 w-8 place-items-center rounded-lg border border-white/70 bg-white/80 text-slate shadow-glass hover:text-ink"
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
              className="fixed inset-0 z-40 bg-ink/50 lg:hidden"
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
                className="absolute right-3 top-5 z-10 rounded-md p-1 text-slate hover:bg-muted hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
              <Sidebar role={me.role} onNavigate={() => setDrawer(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <header
        data-print-hide
        className="glass-chrome sticky top-0 z-20 flex h-[72px] items-center gap-3 border-b border-white/50 px-4 sm:px-6 lg:px-8"
      >
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 lg:hidden"
          onClick={() => setDrawer(true)}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <SearchButton onOpen={() => setPalette(true)} />
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10 sm:hidden"
          onClick={() => setPalette(true)}
          aria-label="Search"
        >
          <Search className="h-5 w-5" />
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {showOrg && <OrgSwitcher />}
          <LanguageToggle className="hidden sm:inline-flex" />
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
        className="mx-auto w-full max-w-[1280px] px-4 pb-10 pt-4 sm:px-6 lg:px-8"
      >
        {children}
      </motion.main>
      {/* i18n boundary: the assistant widget and the command palette stay English for now. */}
      <AssistantWidget role={me.role} />
      <CommandPalette role={me.role} open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}
