"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  Building2,
  ChevronDown,
  EyeOff,
  FileSearch,
  FileWarning,
  Fingerprint,
  Flag,
  KeyRound,
  Lock,
  Menu,
  ScrollText,
  Search,
  ShieldCheck,
  UploadCloud,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { NetworkArt } from "@/components/illustrations";
import { LinkButtonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay }}
    >
      {children}
    </motion.div>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const links = [
    ["How it works", "#how"],
    ["Who it's for", "#roles"],
    ["Privacy & security", "#privacy"],
    ["FAQ", "#faq"],
  ];
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4">
      <div
        className={cn(
          "mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl px-4 transition-all",
          scrolled ? "glass-strong" : "glass-dark",
        )}
      >
        <Link href="/" aria-label="OfferTrust home">
          <Logo dark={!scrolled} />
        </Link>
        <nav
          aria-label="Marketing"
          className={cn(
            "hidden items-center gap-7 text-sm font-medium md:flex",
            scrolled ? "text-slate" : "text-white/70",
          )}
        >
          {links.map(([l, h]) => (
            <a key={h} href={h} className={scrolled ? "hover:text-navy" : "hover:text-white"}>
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className={cn(
              "hidden rounded-lg px-3 py-2 text-sm font-medium sm:block",
              scrolled ? "text-ink hover:bg-muted" : "text-white hover:bg-white/10",
            )}
          >
            Sign in
          </Link>
          <Link href="/register" className={LinkButtonClass("primary", "sm")}>
            Get started
          </Link>
          <button
            className={cn("rounded-lg p-2 md:hidden", scrolled ? "text-ink" : "text-white")}
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="glass-strong mx-auto mt-2 max-w-6xl rounded-2xl p-3 md:hidden">
          {links.map(([l, h]) => (
            <a
              key={h}
              href={h}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-muted"
            >
              {l}
            </a>
          ))}
          <Link href="/login" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-brand">
            Sign in
          </Link>
        </div>
      )}
    </header>
  );
}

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
                className={cn("lift h-full rounded-3xl border border-line bg-linear-to-b to-white p-7", g as string)}
              >
                <span className="glass grid h-12 w-12 place-items-center rounded-2xl text-navy">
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
      <div className="aurora-dark absolute inset-0" aria-hidden="true" />
      <div
        className="animate-drift absolute -right-20 top-10 h-72 w-72 rounded-full bg-brand/25 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-6xl px-5">
        <Reveal>
          <p className="text-sm font-semibold text-[#7fd1bc]">How OfferTrust works</p>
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
              className="glass-dark lift relative h-full rounded-3xl p-6"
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
    <section id="roles" className="app-backdrop relative py-24">
      <div className="mx-auto max-w-6xl px-5">
        <Reveal>
          <p className="text-sm font-semibold text-brand">Built for every side of hiring</p>
          <h2 className="mt-2 text-4xl font-semibold tracking-tight text-navy">One network, clear workspaces.</h2>
        </Reveal>
        <div role="tablist" aria-label="Roles" className="glass mt-8 inline-flex rounded-2xl p-1.5">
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
              <div className="glass-strong rounded-3xl p-5">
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
                  "lift relative h-full overflow-hidden rounded-3xl border border-line p-7",
                  i === 0 ? "aurora-dark text-white" : "glass-strong",
                )}
              >
                <span
                  className={cn(
                    "grid h-12 w-12 place-items-center rounded-2xl",
                    i === 0 ? "glass-dark text-white" : "bg-navy text-white",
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

export function TransparencySection() {
  return (
    <section className="app-backdrop py-24">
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
              <li key={t} className="glass flex gap-3 rounded-2xl px-4 py-3 text-sm text-ink">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="glass-strong rounded-[2rem] p-6">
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

const FAQ = [
  [
    "Does OfferTrust prove an offer is real?",
    "It records what evidence is available. An offer is VERIFIED only when a verified organization has confirmed it (or issued it through OfferTrust) and its integrity checks pass. Anything less is shown as pending, unconfirmed or needing review — never as 'fake'.",
  ],
  [
    "Who can see my salary?",
    "You, and the issuing organization for offers it issued. A recruiter sees compensation only if you approve a specific, time-limited request — and you can revoke it instantly.",
  ],
  [
    "Does AI decide anything?",
    "No. AI only helps extract fields and explain signals. Verification, consent and fraud outcomes are decided by deterministic rules and human reviewers.",
  ],
  [
    "Is the credential a legal certificate?",
    "No. It is an informational record within the OfferTrust network and reflects the information available at the time of checking.",
  ],
];
export function FaqSection() {
  return (
    <section id="faq" className="mx-auto max-w-3xl px-5 py-24">
      <Reveal>
        <h2 className="text-center text-4xl font-semibold tracking-tight text-navy">Questions, answered honestly</h2>
      </Reveal>
      <div className="mt-10 space-y-3">
        {FAQ.map(([q, a]) => (
          <details
            key={q}
            className="glass-strong group rounded-2xl px-5 py-4 [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer items-center justify-between gap-4 text-[15px] font-medium text-navy">
              {q}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-slate transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-slate">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function CtaSection() {
  return (
    <section className="px-5 pb-24">
      <div className="aurora-dark relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-8 py-16 text-center text-white">
        <div
          className="animate-drift absolute -left-10 top-0 h-60 w-60 rounded-full bg-brand/40 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="animate-drift absolute -right-10 bottom-0 h-60 w-60 rounded-full bg-ok/30 blur-3xl [animation-delay:-8s]"
          aria-hidden="true"
        />
        <div className="relative">
          <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">Ready to trust every offer?</h2>
          <p className="mx-auto mt-4 max-w-xl text-white/70">
            Verification reflects the evidence available at the time of checking. OfferTrust credentials are
            informational and not legal certifications.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/register"
              className={LinkButtonClass("primary", "lg", "shadow-[0_10px_30px_-8px_rgba(49,94,251,0.8)]")}
            >
              Get started free
            </Link>
            <Link
              href="/verify"
              className={LinkButtonClass(
                "outline",
                "lg",
                "glass-dark border-white/20 bg-transparent text-white hover:bg-white/10",
              )}
            >
              Check a credential
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-slate sm:flex-row">
        <Logo size={26} />
        <p>Trust every offer. Verify every opportunity.</p>
        <div className="flex gap-5">
          <Link href="/login" className="hover:text-navy">
            Sign in
          </Link>
          <Link href="/verify" className="hover:text-navy">
            Verify
          </Link>
        </div>
      </div>
    </footer>
  );
}
