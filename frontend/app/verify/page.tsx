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

export default function VerifyLookup() {
  const router = useRouter();
  const [id, setId] = useState("");
  return (
    <div className="bg-canvas min-h-screen">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-5">
          <Link href="/" aria-label="OfferTrust home">
            <Logo serif />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <ShieldCheck className="h-7 w-7" />
        </span>
        <Eyebrow className="mt-5">Public verification</Eyebrow>
        <h1 className="mt-2 font-display text-3xl leading-tight text-ink sm:text-4xl">Verify an offer credential</h1>
        <p className="mt-2 text-slate">
          Enter the credential ID printed on a candidate&apos;s Verification Passport, or scan its QR code. You&apos;ll
          see only public-safe information.
        </p>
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
              aria-label="Credential ID"
              className="h-12 pl-9 font-mono"
            />
          </div>
          <Button type="submit" size="lg">
            Verify
          </Button>
        </form>
        <LedgerAnchor />
      </main>
    </div>
  );
}
