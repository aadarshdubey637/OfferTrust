import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function Footer() {
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-slate sm:flex-row">
        <Logo serif size={26} />
        <p>© OfferTrust · Informational verification, not a legal certification.</p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link href="/login" className="hover:text-ink">
            Sign in
          </Link>
          <Link href="/verify" className="hover:text-ink">
            Verify
          </Link>
        </nav>
      </div>
    </footer>
  );
}
