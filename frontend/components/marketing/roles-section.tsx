"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Building2, UserCheck, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LinkButtonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

const ROLES = [
  {
    id: "candidate",
    label: "Candidates",
    icon: UserCheck,
    title: "Your offers. Your control.",
    points: [
      "Upload offers and track every status",
      "Approve, narrow or revoke who sees your pay",
      "Compare offers side by side",
    ],
    mock: [
      ["Senior Software Engineer", "Verified", "ok"],
      ["Product Designer", "Awaiting issuer", "warn"],
      ["Data Analyst", "Needs review", "warn"],
    ],
  },
  {
    id: "hr",
    label: "HR professionals",
    icon: Users,
    title: "Verify in seconds, not days.",
    points: [
      "Check a credential's issuer, status and integrity",
      "Ask for consent for exactly what you need",
      "See only what the candidate allows",
    ],
    mock: [
      ["Issuer", "Verified", "ok"],
      ["Offer status", "Active", "ok"],
      ["Compensation", "Consent required", "warn"],
    ],
  },
  {
    id: "company",
    label: "Companies",
    icon: Building2,
    title: "Authentic offers, on record.",
    points: [
      "Issue signed, verifiable offers",
      "Confirm candidate-submitted letters",
      "Amend or withdraw with a full history",
    ],
    mock: [
      ["Offer issued", "Verified", "ok"],
      ["Candidate letter", "Needs your confirmation", "warn"],
      ["Offer amended", "v2 · re-verified", "ok"],
    ],
  },
] as const;
export function RolesSection() {
  const [tab, setTab] = useState<(typeof ROLES)[number]["id"]>("candidate");
  const r = ROLES.find((x) => x.id === tab)!;
  return (
    <section id="roles" className="bg-canvas relative py-24">
      <div className="mx-auto max-w-6xl px-5">
        <Reveal>
          <p className="text-sm font-semibold text-brand">Built for every side of hiring</p>
          <h2 className="mt-2 text-4xl font-semibold tracking-tight text-navy">One network, clear workspaces.</h2>
        </Reveal>
        <div
          role="tablist"
          aria-label="Roles"
          className="border border-line bg-white mt-8 inline-flex rounded-2xl p-1.5"
        >
          {ROLES.map((x) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={tab === x.id}
              onClick={() => setTab(x.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all",
                tab === x.id ? "bg-navy text-white shadow-md" : "text-slate hover:text-navy",
              )}
            >
              <x.icon className="h-4 w-4" />
              {x.label}
            </button>
          ))}
        </div>
        <div className="mt-8 grid items-center gap-8 lg:grid-cols-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab + "t"}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={{ duration: 0.25 }}
            >
              <h3 className="text-3xl font-semibold tracking-tight text-navy">{r.title}</h3>
              <ul className="mt-5 space-y-3">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-3 text-[15px] text-slate">
                    <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-ok" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
              <Link href="/register" className={LinkButtonClass("dark", "md", "mt-7")}>
                Get started
              </Link>
            </motion.div>
          </AnimatePresence>
          <AnimatePresence mode="wait">
            <motion.div
              key={tab + "m"}
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="relative"
            >
              <div
                className="absolute -inset-6 -z-10 rounded-[2rem] bg-linear-to-br from-brand/20 to-ok/15 blur-2xl"
                aria-hidden="true"
              />
              <div className="border border-line bg-white rounded-3xl p-5">
                <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-bad/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-warn/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-ok/70" />
                  <span className="ml-3 h-2 w-24 rounded-full bg-muted" />
                </div>
                <div className="space-y-2.5">
                  {r.mock.map(([a, b, tone]) => (
                    <div
                      key={a}
                      className="flex items-center justify-between rounded-xl bg-white/80 px-4 py-3 shadow-card"
                    >
                      <span className="text-sm font-medium text-navy">{a}</span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-medium",
                          tone === "ok" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn-ink",
                        )}
                      >
                        {b}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-center text-[11px] text-slate">Illustrative interface — not real data</p>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
