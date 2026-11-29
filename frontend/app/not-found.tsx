import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LinkButtonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <Logo className="mb-8" />
        <p className="font-mono text-sm text-slate">404</p>
        <h1 className="mt-1 text-2xl font-semibold text-navy">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-slate">The link may be wrong, or the page may have moved.</p>
        <Link href="/" className={LinkButtonClass("primary", "md", "mt-6")}>
          Back to home
        </Link>
      </div>
    </div>
  );
}
