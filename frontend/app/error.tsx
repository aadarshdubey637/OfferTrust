"use client";

import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button, LinkButtonClass } from "@/components/ui/button";

/**
 * Route-level error boundary: a failure while rendering one page shows a recoverable
 * message instead of a blank screen. No error details are shown (they may contain internals).
 */
export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="grid min-h-[60vh] place-items-center px-6 text-center">
      <div>
        <Logo className="mb-6" />
        <h1 className="text-2xl font-semibold text-navy">Something went wrong on this page</h1>
        <p className="mt-2 text-slate">Your data is safe. Try again, or go back to the home page.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/" className={LinkButtonClass("outline", "md")}>
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
