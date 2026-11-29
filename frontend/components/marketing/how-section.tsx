"use client";

import { motion } from "framer-motion";
import { BadgeCheck, Building2, FileSearch, UploadCloud } from "lucide-react";
import { Reveal } from "./reveal";

const STEPS = [
  {
    icon: UploadCloud,
    title: "Upload or issue",
    text: "Candidates upload an offer PDF. Verified companies issue offers directly through OfferTrust.",
  },
  {
    icon: FileSearch,
    title: "Extract & check",
    text: "Fields are extracted with page-level evidence, then checked for integrity, duplicates and inconsistencies.",
  },
  {
    icon: Building2,
    title: "Issuer confirms",
    text: "An authorized member of a verified organization confirms the offer. Appearance alone never verifies it.",
  },
  {
    icon: BadgeCheck,
    title: "Get a credential",
    text: "A signed Verification Passport is created with a public-safe check page and QR code.",
  },
];
export function HowSection() {
  return (
    <section id="how" className="relative overflow-hidden py-24 text-white">
      <div className="bg-navy absolute inset-0" aria-hidden="true" />
      <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-brand/25 blur-3xl" aria-hidden="true" />
      <div className="relative mx-auto max-w-6xl px-5">
        <Reveal>
          <p className="text-sm font-semibold text-brand-bright">How OfferTrust works</p>
          <h2 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight">
            From a PDF to a verifiable credential.
          </h2>
        </Reveal>
        <ol className="relative mt-12 grid gap-5 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="border border-white/10 bg-navy-2 transition-colors hover:border-slate/40 relative h-full rounded-3xl p-6"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand shadow-[0_8px_24px_-6px_rgba(49,94,251,0.8)]">
                  <s.icon className="h-5 w-5" />
                </span>
                <span className="font-mono text-xs text-white/75">0{i + 1}</span>
              </div>
              <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-white/75">{s.text}</p>
            </motion.li>
          ))}
        </ol>
        <p className="mt-10 max-w-2xl text-sm text-white/75">
          AI assists with extraction and explanations only. It never decides verification, consent, or fraud outcomes —
          those require evidence and human review.
        </p>
      </div>
    </section>
  );
}
