"use client";

import { CornerDownLeft, FileText, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Role } from "@/lib/api/types";
import { useOffers } from "@/lib/hooks/queries";
import { NAV } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const RECENT_KEY = "ot_recent_items"; // non-sensitive page paths only
type Item = { id: string; label: string; hint: string; href: string; group: string };

const ACTIONS: Partial<Record<Role, Item[]>> = {
  CANDIDATE: [
    { id: "a-up", label: "Upload offer letter", hint: "Action", href: "/candidate/upload", group: "Quick actions" },
  ],
  COMPANY_ADMIN: [
    { id: "a-issue", label: "Issue an offer", hint: "Action", href: "/company/offers/create", group: "Quick actions" },
    { id: "a-ver", label: "Verify a credential", hint: "Action", href: "/hr/verification", group: "Quick actions" },
  ],
  HR: [{ id: "a-ver", label: "Verify a credential", hint: "Action", href: "/hr/verification", group: "Quick actions" }],
};

function readRecent(): Item[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}

export function CommandPalette({ role, open, onClose }: { role: Role; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const canSearchOffers = role === "CANDIDATE" || role === "COMPANY_ADMIN";
  const [dq, setDq] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const offers = useOffers(canSearchOffers && open && dq.length >= 2 ? { q: dq, limit: 5 } : undefined);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const pages: Item[] = NAV[role].flatMap((s) =>
      s.items.map((i) => ({ id: i.href, label: i.label, hint: "Go to page", href: i.href, group: "Pages" })),
    );
    const base = [...(ACTIONS[role] ?? []), ...pages];
    const needle = q.trim().toLowerCase();
    const found: Item[] =
      canSearchOffers && dq.length >= 2 && offers.data
        ? offers.data.items.map((o) => ({
            id: o.id,
            label: o.job_title,
            hint: o.offertrust_id,
            href: `/${role === "CANDIDATE" ? "candidate" : "company"}/offers/${o.id}`,
            group: "Offers",
          }))
        : [];
    if (!needle) {
      const recent = readRecent()
        .filter((r) => base.some((b) => b.href === r.href))
        .slice(0, 3)
        .map((r) => ({ ...r, group: "Recent" }));
      return [...recent, ...base];
    }
    return [...found, ...base.filter((b) => b.label.toLowerCase().includes(needle))];
  }, [q, role, offers.data, dq, canSearchOffers]);

  function go(it: Item) {
    const recent = [{ ...it, group: "Recent" }, ...readRecent().filter((r) => r.href !== it.href)].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    onClose();
    router.push(it.href);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter" && items[sel]) {
      e.preventDefault();
      go(items[sel]);
    }
  }

  let last = "";
  return (
    <dialog
      ref={ref}
      onClose={() => {
        setQ("");
        setSel(0);
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Command palette"
      className="mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl rounded-card border border-line bg-white p-0 shadow-pop"
    >
      {open && (
        <div onKeyDown={onKey}>
          <div className="flex items-center gap-2 border-b border-line px-4">
            <Search className="h-4 w-4 text-slate" aria-hidden="true" />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSel(0);
              }}
              placeholder={canSearchOffers ? "Search offers, pages and actions…" : "Search pages and actions…"}
              aria-label="Search"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmd-list"
              className="h-12 flex-1 bg-transparent text-sm text-ink placeholder:text-[#6b7a8d] focus:outline-none"
            />
            <kbd className="rounded border border-line px-1.5 text-xs text-slate">Esc</kbd>
          </div>
          <ul id="cmd-list" role="listbox" className="max-h-80 overflow-y-auto p-2">
            {items.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-slate">
                {offers.isFetching ? "Searching…" : "Nothing matches. Try a role, an OfferTrust ID or a page name."}
              </li>
            )}
            {items.map((it, i) => {
              const header = it.group !== last ? (last = it.group) : null;
              return (
                <li key={`${it.group}-${it.id}`} role="presentation">
                  {header && <p className="px-3 pb-1 pt-2 text-xs font-semibold text-slate">{header}</p>}
                  <button
                    role="option"
                    aria-selected={i === sel}
                    onMouseEnter={() => setSel(i)}
                    onClick={() => go(it)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm",
                      i === sel ? "bg-muted" : "",
                    )}
                  >
                    {it.group === "Offers" ? (
                      <FileText className="h-4 w-4 text-slate" aria-hidden="true" />
                    ) : (
                      <CornerDownLeft className="h-4 w-4 text-slate" aria-hidden="true" />
                    )}
                    <span className="flex-1 truncate font-medium text-ink">{it.label}</span>
                    <span className={cn("truncate text-xs text-slate", it.group === "Offers" && "font-mono")}>
                      {it.hint}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </dialog>
  );
}
