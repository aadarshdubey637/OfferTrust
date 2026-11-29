"use client";

import { Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Eyebrow } from "@/components/ui/eyebrow";
import { LedgerAnchor } from "@/components/shared/ledger-anchor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { LanguageToggle } from "@/components/shared/language-switch";
import { LanguageProvider, useT } from "@/lib/i18n/language-provider";

/** Public credential lookup; copy follows the EN/hi toggle (the signed-in app stays English). */
export default function VerifyLookupPage() {
  return (
    <LanguageProvider>
      <VerifyLookup />
    </LanguageProvider>
  );
}

function VerifyLookup() {
  const router = useRouter();
  const t = useT();
  const [id, setId] = useState("");
  return (
    <div className="bg-canvas min-h-screen">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" aria-label={t.nav.home}>
            <Logo serif />
          </Link>
          <LanguageToggle />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <ShieldCheck className="h-7 w-7" />
        </span>
        <Eyebrow className="mt-5">{t.verify.eyebrow}</Eyebrow>
        <h1 className="mt-2 font-display text-3xl leading-tight text-ink sm:text-4xl">{t.verify.title}</h1>
        <p className="mt-2 text-slate">{t.verify.intro}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (id.trim()) router.push(`/verify/${encodeURIComponent(id.trim().toUpperCase())}`);
          }}
          className="mt-8 flex gap-2"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
              aria-hidden="true"
            />
            <Input
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="OTC-2026-XXXXXXXXXXXX"
              aria-label={t.verify.idLabel}
              className="h-12 pl-9 font-mono"
            />
          </div>
          <Button type="submit" size="lg">
            {t.verify.submit}
          </Button>
        </form>
        <LedgerAnchor />
      </main>
    </div>
  );
}
