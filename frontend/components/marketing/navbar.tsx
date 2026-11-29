"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { LanguageToggle } from "@/components/shared/language-switch";
import { LinkButtonClass } from "@/components/ui/button";
import { useT } from "@/lib/i18n/language-provider";

const HREFS = ["#how", "#roles", "#privacy", "#faq"] as const;

export function Navbar() {
  const [open, setOpen] = useState(false);
  const t = useT();
  const links = HREFS.map((h, i) => [t.nav.links[i], h] as const);
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
        <Link href="/" aria-label={t.nav.home}>
          <Logo serif size={30} />
        </Link>
        <nav aria-label={t.nav.aria} className="hidden items-center gap-7 text-sm font-medium text-slate md:flex">
          {links.map(([l, h]) => (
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
          <LanguageToggle className="hidden md:inline-flex" />
          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-muted sm:block"
          >
            {t.nav.signIn}
          </Link>
          <Link href="/register" className={LinkButtonClass("primary", "sm")}>
            {t.nav.getStarted}
          </Link>
          <button
            type="button"
            className="rounded-lg p-2 text-ink hover:bg-muted md:hidden"
            aria-label={t.nav.menu}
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
          {links.map(([l, h]) => (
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
            {t.nav.signIn}
          </Link>
          <LanguageToggle className="mx-3 my-2" />
        </div>
      )}
    </header>
  );
}
