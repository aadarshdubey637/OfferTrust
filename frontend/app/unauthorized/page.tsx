import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LinkButtonClass } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";

export default function Unauthorized() {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-6 text-center">
      <div>
        <Logo className="mb-8" />
        <Eyebrow className="mb-2">Access restricted</Eyebrow>
        <h1 className="font-display text-3xl leading-tight text-ink">You don&apos;t have access to this page</h1>
        <p className="mt-2 text-slate">Sign in with an account that has the right role.</p>
        <Link href="/login" className={LinkButtonClass("primary", "md", "mt-6")}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
