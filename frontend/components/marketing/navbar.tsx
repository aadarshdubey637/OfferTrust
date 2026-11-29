"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { LinkButtonClass } from "@/components/ui/button";

const LINKS = [
  ["How it works", "#how"],
  ["Who it's for", "#roles"],
  ["Privacy", "#privacy"],
  ["FAQ", "#faq"],
] as const;

export function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
        <Link href="/" aria-label="OfferTrust home">
          <Logo serif size={30} />
        </Link>
        <nav aria-label="Marketing" className="hidden items-center gap-7 text-sm font-medium text-slate md:flex">
          {LINKS.map(([l, h]) => (
            <a
              key={h}
              href={h}
              className="relative hover:text-ink after:absolute after:-bottom-1 after:left-0 after:h-0.5 after:w-0 after:rounded-full after:bg-brand after:transition-all hover:after:w-full"
            >
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-muted sm:block"
          >
            Sign in
          </Link>
          <Link href="/register" className={LinkButtonClass("primary", "sm")}>
            Get started
          </Link>
          <button
            type="button"
            className="rounded-lg p-2 text-ink hover:bg-muted md:hidden"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls="marketing-menu"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div id="marketing-menu" className="border-t border-line bg-canvas px-5 py-3 md:hidden">
          {LINKS.map(([l, h]) => (
            <a
              key={h}
              href={h}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-muted"
            >
              {l}
            </a>
          ))}
          <Link href="/login" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-brand">
            Sign in
          </Link>
        </div>
      )}
    </header>
  );
}
