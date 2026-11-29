"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { LinkButtonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const links = [
    ["How it works", "#how"],
    ["Who it's for", "#roles"],
    ["Privacy & security", "#privacy"],
    ["FAQ", "#faq"],
  ];
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
      <div
        className={cn(
          "mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl px-4 transition-all",
          scrolled ? "border border-line bg-white" : "border border-white/10 bg-navy-2",
        )}
      >
        <Link href="/" aria-label="OfferTrust home">
          <Logo dark={!scrolled} />
        </Link>
        <nav
          aria-label="Marketing"
          className={cn(
            "hidden items-center gap-7 text-sm font-medium md:flex",
            scrolled ? "text-slate" : "text-white/70",
          )}
        >
          {links.map(([l, h]) => (
            <a key={h} href={h} className={scrolled ? "hover:text-navy" : "hover:text-white"}>
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className={cn(
              "hidden rounded-lg px-3 py-2 text-sm font-medium sm:block",
              scrolled ? "text-ink hover:bg-muted" : "text-white hover:bg-white/10",
            )}
          >
            Sign in
          </Link>
          <Link href="/register" className={LinkButtonClass("primary", "sm")}>
            Get started
          </Link>
          <button
            className={cn("rounded-lg p-2 md:hidden", scrolled ? "text-ink" : "text-white")}
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border border-line bg-white mx-auto mt-2 max-w-6xl rounded-2xl p-3 md:hidden">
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
            Sign in
          </Link>
        </div>
      )}
    </header>
  );
}
