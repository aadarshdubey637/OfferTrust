"use client";

import { SceneBackdrop } from "@/components/illustrations";
import { motion } from "framer-motion";
import { Eye, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { DocumentShield, OrbitRings } from "@/components/illustrations";

const POINTS = [
  [ShieldCheck, "Issuer-first verification", "A confirmation from the issuing organization outranks how a PDF looks."],
  [Lock, "Compensation stays private", "Shared only with a verifier you approve — and revocable any time."],
  [Eye, "Every decision is traceable", "A tamper-evident history for each verification and access."],
] as const;

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="aurora-dark relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <SceneBackdrop className="opacity-90" />
        <div
          className="animate-drift absolute -left-20 top-1/4 h-72 w-72 rounded-full bg-brand/35 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="animate-drift absolute -right-10 bottom-10 h-72 w-72 rounded-full bg-ok/25 blur-3xl [animation-delay:-7s]"
          aria-hidden="true"
        />
        <OrbitRings className="absolute -right-40 top-1/2 h-[620px] w-[620px] -translate-y-1/2 opacity-60" />
        <Link href="/" aria-label="OfferTrust home" className="relative">
          <Logo dark size={36} />
        </Link>
        <div className="relative">
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            className="glass-dark mb-8 inline-block rounded-3xl p-4"
          >
            <DocumentShield className="h-28 w-24" />
          </motion.div>
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">
            Trust every offer.
            <br />
            <span className="bg-linear-to-r from-[#8FA8FF] to-[#4fd1a5] bg-clip-text text-transparent">
              Verify every opportunity.
            </span>
          </h2>
          <p className="mt-4 max-w-md text-white/70">
            Recruitment verification built on evidence, privacy, and transparency.
          </p>
          <ul className="mt-9 space-y-3.5 text-sm">
            {POINTS.map(([Icon, t, d], i) => (
              <motion.li
                key={t}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.1 }}
                className="glass-dark flex gap-3 rounded-2xl p-3.5"
              >
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/80">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block font-medium text-white">{t}</span>
                  <span className="text-white/65">{d}</span>
                </span>
              </motion.li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/40">
          © OfferTrust · Informational verification, not a legal certification.
        </p>
      </div>
      <div className="app-backdrop relative flex items-center justify-center px-5 py-12">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="glass-strong w-full max-w-[440px] rounded-3xl p-8"
        >
          <Link href="/" className="mb-6 inline-block lg:hidden">
            <Logo />
          </Link>
          <h1 className="text-[28px] font-semibold tracking-tight text-navy">{title}</h1>
          <p className="mt-1.5 text-slate">{subtitle}</p>
          <div className="mt-7">{children}</div>
          <div className="mt-6 text-center text-sm text-slate">{footer}</div>
        </motion.div>
      </div>
    </main>
  );
}
