"use client";

import { EyeOff, Fingerprint, Flag, Lock, ScrollText, ShieldCheck } from "lucide-react";

export function PrincipleStrip() {
  const items = [
    [ShieldCheck, "Issuer-first verification"],
    [Lock, "Consent-based sharing"],
    [Fingerprint, "Ed25519-signed credentials"],
    [ScrollText, "Tamper-evident audit trail"],
    [EyeOff, "Minimal public checks"],
    [Flag, "Evidence-backed fraud review"],
  ];
  return (
    <div className="relative overflow-hidden border-b border-line bg-white py-5">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-9 gap-y-3 px-5">
        {items.map(([I, t]) => {
          const Icon = I as typeof ShieldCheck;
          return (
            <span key={t as string} className="flex items-center gap-2 text-[13px] font-medium text-slate">
              <Icon className="h-4 w-4 text-brand" />
              {t as string}
            </span>
          );
        })}
      </div>
    </div>
  );
}
