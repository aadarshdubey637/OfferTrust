"use client";

import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ArrowRight, EyeOff, Fingerprint, Lock, QrCode, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { OrbitRings, SceneBackdrop } from "@/components/illustrations";
import { LinkButtonClass } from "@/components/ui/button";

function TiltCard({ children }: { children: React.ReactNode }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [9, -9]), { stiffness: 140, damping: 16 });
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-11, 11]), { stiffness: 140, damping: 16 });
  return (
    <motion.div
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1000 }}
      onMouseMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - b.left) / b.width - 0.5);
        y.set((e.clientY - b.top) / b.height - 0.5);
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
      className="will-change-transform"
    >
      {children}
    </motion.div>
  );
}

const rows = [
  ["Issuer", "Example Org (demo)"],
  ["Issuer status", "Verified"],
  ["Offer", "Active"],
  ["Integrity", "Valid"],
  ["Level", "Issuer confirmed"],
  ["Revocation", "None"],
];

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <SceneBackdrop className="opacity-90" />
      <div className="aurora-dark absolute inset-0" aria-hidden="true" />
      <div className="grid-lines absolute inset-0 opacity-30 [filter:invert(1)]" aria-hidden="true" />
      <div
        className="animate-drift absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand/30 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="animate-drift absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-ok/25 blur-3xl [animation-delay:-6s]"
        aria-hidden="true"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-32 lg:grid-cols-[1.05fr_1fr] lg:pt-36">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <span className="glass-dark inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-white/85">
            <Sparkles className="h-3.5 w-3.5 text-[#7fd1bc]" /> Offer verification network · evidence, privacy,
            transparency
          </span>
          <h1 className="mt-6 text-[44px] font-semibold leading-[1.04] tracking-tight text-white sm:text-6xl lg:text-[68px]">
            Trust every offer.
            <br />
            <span className="bg-linear-to-r from-[#8FA8FF] via-[#6b8cff] to-[#4fd1a5] bg-clip-text text-transparent">
              Verify every opportunity.
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">
            One trusted platform to verify recruitment offers, protect compensation privacy, and build confidence
            between candidates and recruiters.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/verify"
              className={LinkButtonClass("primary", "lg", "shadow-[0_10px_30px_-8px_rgba(49,94,251,0.7)]")}
            >
              Verify an offer <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#how"
              className={LinkButtonClass(
                "outline",
                "lg",
                "glass-dark border-white/20 bg-transparent text-white hover:bg-white/10",
              )}
            >
              Explore how it works
            </a>
          </div>
          <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/75">
            {[
              [ShieldCheck, "Issuer-first verification"],
              [Lock, "Consent-controlled pay"],
              [Fingerprint, "Ed25519-signed credentials"],
            ].map(([I, t]) => {
              const Icon = I as typeof ShieldCheck;
              return (
                <li key={t as string} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-[#7fd1bc]" />
                  {t as string}
                </li>
              );
            })}
          </ul>
        </motion.div>

        <div className="relative mx-auto h-[500px] w-full max-w-[520px]">
          <OrbitRings className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 animate-float-slow opacity-90" />
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15 }}
            className="absolute inset-x-4 top-12"
          >
            <TiltCard>
              <div className="glass-dark relative overflow-hidden rounded-3xl p-6 text-white">
                <div
                  className="shimmer animate-shimmer pointer-events-none absolute inset-0 opacity-30"
                  aria-hidden="true"
                />
                <div className="relative flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <LogoMark size={30} />
                    <span className="text-sm font-semibold">Verification Passport</span>
                  </div>
                  <span className="relative inline-flex items-center gap-1.5 rounded-full bg-ok px-3 py-1 text-xs font-semibold">
                    <span className="animate-pulse-ring absolute inset-0 rounded-full bg-ok/60" aria-hidden="true" />
                    <ShieldCheck className="relative h-3.5 w-3.5" />
                    <span className="relative">Valid</span>
                  </span>
                </div>
                <p className="relative mt-6 text-[11px]st text-white/75">Credential ID</p>
                <p className="relative mt-1 font-mono text-[22px]">OTC-DEMO-0000000000</p>
                <dl className="relative mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
                  {rows.map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[10.5px] text-white/75">{k}</dt>
                      <dd className="text-sm font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="relative mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                  <span className="flex items-center gap-1.5 text-[11px] text-white/75">
                    <EyeOff className="h-3 w-3" /> No salary or personal data
                  </span>
                  <QrCode className="h-10 w-10 text-white/80" aria-hidden="true" />
                </div>
              </div>
            </TiltCard>
          </motion.div>

          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            className="glass absolute -left-2 top-2 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5"
          >
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ok-soft text-ok">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-navy">Issuer verified</span>
              <span className="text-[11px] text-slate">Confirmed by authorized member</span>
            </span>
          </motion.div>
          <motion.div
            animate={{ y: [0, 12, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
            className="glass absolute -right-3 top-[44%] flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5"
          >
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand">
              <Fingerprint className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-navy">Integrity valid</span>
              <span className="text-[11px] text-slate">SHA-256 · signature OK</span>
            </span>
          </motion.div>
          <motion.div
            animate={{ y: [0, -12, 0] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1.6 }}
            className="glass absolute -bottom-1 left-6 flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5"
          >
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-warn-soft text-warn-ink">
              <Lock className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-navy">Compensation private</span>
              <span className="text-[11px] text-slate">Shared only with consent</span>
            </span>
          </motion.div>
        </div>
      </div>
      <p className="relative pb-6 text-center text-xs text-white/75">
        Illustration only — a sample credential, not a real verification.
      </p>
    </section>
  );
}
