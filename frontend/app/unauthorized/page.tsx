import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LinkButtonClass } from "@/components/ui/button";

export default function Unauthorized() {
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <Logo className="mb-8" />
        <h1 className="text-2xl font-semibold text-navy">You don&apos;t have access to this page</h1>
        <p className="mt-2 text-slate">Sign in with an account that has the right role.</p>
        <Link href="/login" className={LinkButtonClass("primary", "md", "mt-6")}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
