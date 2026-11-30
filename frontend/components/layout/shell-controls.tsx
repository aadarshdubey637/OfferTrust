"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronDown, LogOut, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Role } from "@/lib/api/types";
import { useActiveOrg } from "@/lib/hooks/org";
import { useProfile } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

/** Organization switcher for users who belong to several organizations. */
export function OrgSwitcher() {
  const { orgs, active, setActive } = useActiveOrg();
  if (!active) return null;
  return (
    <label className="flex h-11 max-w-[9.5rem] items-center gap-2 rounded-xl border border-white/70 bg-white/75 px-3 text-sm shadow-glass sm:max-w-none">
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

export function UserMenu({ role, email }: { role: Role; email: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const t = useAppT();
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
        className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 hover:bg-muted"
      >
        <span className="grid h-10 w-10 place-items-center rounded-full bg-forest text-sm font-semibold text-white">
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
              {t.roles[role]}
            </p>
          </div>
          <Link
            href="/account/profile"
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm hover:bg-muted"
          >
            {t.shell.profile}
          </Link>
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-bad hover:bg-bad-soft"
          >
            <LogOut className="h-4 w-4" /> {t.shell.signOut}
          </button>
        </div>
      )}
    </div>
  );
}

export function SearchButton({ onOpen }: { onOpen: () => void }) {
  const t = useAppT();
  return (
    <button
      onClick={onOpen}
      aria-label="Search (Ctrl+K)"
      className="relative hidden h-11 w-full max-w-xl flex-1 items-center gap-3 rounded-2xl border border-white/70 bg-white/75 px-4 text-left text-sm text-slate shadow-glass transition-shadow hover:shadow-glass-hover sm:flex"
    >
      <Search className="h-4 w-4" aria-hidden="true" /> <span className="flex-1">{t.shell.search}</span>
      <kbd className="rounded-md border border-line bg-surface-soft px-2 py-0.5 font-sans text-xs text-slate">
        Ctrl K
      </kbd>
    </button>
  );
}
