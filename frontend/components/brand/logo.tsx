import { cn } from "@/lib/utils";

export function LogoMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="var(--color-forest)" />
      <path
        d="M15 10h13l7 7v9.5c0 6-4.6 10.4-10.5 12.5C18.6 36.9 14 32.5 14 26.5V11a1 1 0 0 1 1-1Z"
        fill="var(--color-white)"
        fillOpacity=".96"
      />
      <path d="M28 10v7h7" fill="var(--color-brand-line)" />
      <path
        d="m19.5 25 3.5 3.5 6-7"
        stroke="var(--color-forest)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Mark + wordmark. `serif` renders the wordmark in the display serif (app shell). */
export function Logo({
  className,
  dark = false,
  serif = false,
  size = 32,
}: {
  className?: string;
  dark?: boolean;
  serif?: boolean;
  size?: number;
}) {
  if (serif)
    return (
      <span className={cn("inline-flex items-center gap-2.5", className)}>
        <LogoMark size={size} />
        <span className="font-display text-[22px] leading-none text-ink">OfferTrust</span>
      </span>
    );
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span className={cn("text-[17px] font-semibold tracking-tight", dark ? "text-white" : "text-navy")}>
        Offer<span className={dark ? "text-brand-bright" : "text-brand"}>Trust</span>
      </span>
    </span>
  );
}
