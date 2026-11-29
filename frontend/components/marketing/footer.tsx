"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { useT } from "@/lib/i18n/language-provider";

export function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-slate sm:flex-row">
        <Logo serif size={26} />
        <p>{t.footer.note}</p>
        <nav aria-label={t.footer.aria} className="flex gap-5">
          <Link href="/login" className="hover:text-ink">
            {t.footer.signIn}
          </Link>
          <Link href="/verify" className="hover:text-ink">
            {t.footer.verify}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
