"use client";

import { KeyRound } from "lucide-react";
import { NetworkArt } from "@/components/illustrations";
import { Reveal } from "./reveal";

export function TransparencySection() {
  return (
    <section className="bg-canvas py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <Reveal>
          <p className="text-sm font-semibold text-brand">Fraud reporting & transparency</p>
          <h2 className="mt-2 text-4xl font-semibold tracking-tight text-navy">Accountability backed by evidence.</h2>
          <p className="mt-4 leading-relaxed text-slate">
            Anyone can report a suspicious offer. Reports go to human reviewers who examine evidence, record a reasoned
            decision, and allow appeals. Nobody is flagged because of an automated score, and restricted records are
            never public.
          </p>
          <ul className="mt-6 space-y-3">
            {[
              "Report fake offers, impersonation and misleading pay",
              "Reviewers investigate with cited evidence",
              "Affected parties appeal to a different reviewer",
              "Aggregate-only analytics, small groups suppressed",
            ].map((t) => (
              <li key={t} className="border border-line bg-white flex gap-3 rounded-2xl px-4 py-3 text-sm text-ink">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="border border-line bg-white rounded-[2rem] p-6">
            <NetworkArt className="h-auto w-full" />
            <p className="mt-2 text-center text-xs text-slate">
              One neutral network connecting candidates, companies, HR and reviewers.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
