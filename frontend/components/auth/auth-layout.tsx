import { Eye, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Eyebrow } from "@/components/ui/eyebrow";

const POINTS = [
  [ShieldCheck, "Issuer-first verification", "A confirmation from the issuing organization outranks how a PDF looks."],
  [Lock, "Compensation stays private", "Shared only with a verifier you approve — and revocable any time."],
  [Eye, "Every decision is traceable", "A tamper-evident history for each verification and access."],
] as const;

/** Split auth layout: deep forest brand panel (lg+) and a white form card on cream. */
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
    <main className="auth-screen grid min-h-screen bg-canvas lg:grid-cols-[1fr_1fr]">
      <div className="hidden flex-col justify-between bg-forest p-10 text-white lg:flex">
        <Link
          href="/"
          aria-label="OfferTrust home"
          className="inline-flex w-fit items-center gap-2.5 rounded-xl bg-cream px-3 py-2"
        >
          <Logo serif size={30} />
        </Link>
        <div>
          <Eyebrow tone="light" className="mb-3">
            Verified recruitment offers
          </Eyebrow>
          <h2 className="font-display text-4xl leading-tight text-white">
            Trust every offer. Verify every opportunity.
          </h2>
          <p className="mt-4 max-w-md text-forest-ink">
            Recruitment verification built on evidence, privacy, and transparency.
          </p>
          <ul className="mt-7 space-y-3.5 text-sm">
            {POINTS.map(([Icon, t, d]) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest-deep text-gold">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-semibold text-white">{t}</span>
                  <span className="text-forest-ink">{d}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-forest-ink">© OfferTrust · Informational verification, not a legal certification.</p>
      </div>
      <div className="flex items-center justify-center px-4 py-6 sm:px-5 [@media(max-height:700px)]:py-2">
        <div className="w-full max-w-[440px] rounded-card border border-line bg-white p-6 sm:p-8 [@media(max-height:700px)]:p-6">
          <Link href="/" aria-label="OfferTrust home" className="mb-6 inline-block lg:hidden">
            <Logo serif />
          </Link>
          <h1 className="font-display text-[28px] leading-tight text-ink">{title}</h1>
          <p className="mt-1.5 text-slate">{subtitle}</p>
          <div className="mt-5">{children}</div>
          <div className="mt-5 text-center text-sm text-slate">{footer}</div>
        </div>
      </div>
    </main>
  );
}
