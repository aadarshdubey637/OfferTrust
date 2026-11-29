"use client";

import { EyeOff, Fingerprint, Lock, ScrollText } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export function PrivacySection() {
  const items = [
    [
      Lock,
      "Compensation is private by default",
      "Salary is released only with explicit, purpose-bound, revocable consent.",
      "sm:col-span-2",
    ],
    [
      EyeOff,
      "Minimal public checks",
      "The public page shows issuer, status and integrity — never salary or personal data.",
      "",
    ],
    [
      Fingerprint,
      "Cryptographic integrity",
      "Documents are hashed and credentials are Ed25519-signed, so tampering is detectable.",
      "",
    ],
    [
      ScrollText,
      "Tamper-evident audit trail",
      "Every verification, access and decision is recorded in a hash-chained log.",
      "sm:col-span-2",
    ],
  ];
  return (
    <section id="privacy" className="relative mx-auto max-w-6xl px-5 py-24">
      <Reveal>
        <p className="text-sm font-semibold text-brand">Privacy & security</p>
        <h2 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight text-navy">Your data. Your permission.</h2>
      </Reveal>
      <div className="mt-10 grid gap-5 sm:grid-cols-3">
        {items.map(([I, t, d, span], i) => {
          const Icon = I as typeof Lock;
          return (
            <Reveal key={t as string} delay={i * 0.07} className={span as string}>
              <div
                className={cn(
                  "transition-colors hover:border-slate/40 relative h-full overflow-hidden rounded-3xl border border-line p-7",
                  i === 0 ? "bg-navy text-white" : "border border-line bg-white",
                )}
              >
                <span
                  className={cn(
                    "grid h-12 w-12 place-items-center rounded-2xl",
                    i === 0 ? "border border-white/10 bg-navy-2 text-white" : "bg-navy text-white",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className={cn("mt-5 text-lg font-semibold", i === 0 ? "text-white" : "text-navy")}>
                  {t as string}
                </h3>
                <p className={cn("mt-1.5 text-sm leading-relaxed", i === 0 ? "text-white/70" : "text-slate")}>
                  {d as string}
                </p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
