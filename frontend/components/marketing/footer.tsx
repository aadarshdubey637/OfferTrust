"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-slate sm:flex-row">
        <Logo size={26} />
        <p>Trust every offer. Verify every opportunity.</p>
        <div className="flex gap-5">
          <Link href="/login" className="hover:text-navy">
            Sign in
          </Link>
          <Link href="/verify" className="hover:text-navy">
            Verify
          </Link>
        </div>
      </div>
    </footer>
  );
}
