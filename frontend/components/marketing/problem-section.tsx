"use client";

import { FileWarning, Search, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export function ProblemSection() {
  const items = [
    [
      FileWarning,
      "Fake & edited letters",
      "A PDF can look perfect and still be forged — or look unusual and be genuine. Appearance is not proof.",
      "from-[#FFF6E5]",
    ],
    [
      Search,
      "Unverifiable pay claims",
      "Recruiters can't confirm what a competing offer really pays, so decisions rest on trust alone.",
      "from-[#EAF0FF]",
    ],
    [
      Users,
      "Impersonation & reuse",
      "Fraudsters copy company templates and recycle the same document across many candidates.",
      "from-[#FFF0F0]",
    ],
  ];
  return (
    <section className="relative mx-auto max-w-6xl px-5 py-24">
      <Reveal>
        <p className="text-sm font-semibold text-brand">The problem</p>
        <h2 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight text-navy">
          Offers are easy to fake and hard to check.
        </h2>
      </Reveal>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {items.map(([I, t, d, g], i) => {
          const Icon = I as typeof Search;
          return (
            <Reveal key={t as string} delay={i * 0.08}>
              <div
                className={cn(
                  "transition-colors hover:border-slate/40 h-full rounded-3xl border border-line bg-linear-to-b to-white p-7",
                  g as string,
                )}
              >
                <span className="border border-line bg-white grid h-12 w-12 place-items-center rounded-2xl text-navy">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-navy">{t as string}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate">{d as string}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
