import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton-shimmer rounded-md bg-muted", className)} />;
}

/** IBM Plex Mono: ONLY for OfferTrust IDs, credential IDs, hashes and key fingerprints. */
export function Mono({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[13px]", className)}>{children}</span>;
}

// Each pair is >= 4.5:1. `brand` is kept as an alias of `info` so older call sites keep meaning "in progress", not "verified".
const info = "bg-info-soft/80 text-info border-info-line";
const tones = {
  neutral: "bg-muted/80 text-slate border-line",
  info,
  brand: info,
  ok: "bg-ok-soft/80 text-ok border-brand-line",
  warn: "bg-warn-soft/80 text-warn-ink border-warn-line",
  bad: "bg-bad-soft/80 text-bad border-bad-line",
} as const;
export type Tone = keyof typeof tones;

/** Status badge. Always render text (and an icon where the status carries meaning); never rely on colour alone. */
export function Pill({
  tone = "neutral",
  children,
  className,
  icon,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** Scrolls horizontally on small screens; the header stays visible while the body scrolls (max 70vh). Rows highlight on hover. */
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn("max-h-[70vh] overflow-auto", className)}
      tabIndex={0}
      role="region"
      aria-label="Table (scrollable)"
    >
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm [&_tbody_tr:hover]:bg-surface-subtle [&_tbody_tr:last-child_td]:border-b-0">
        {children}
      </table>
    </div>
  );
}
export const Th = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
  <th
    scope="col"
    className={cn(
      "sticky top-0 z-10 border-b border-line bg-white px-4 py-3 text-xs font-semibold text-slate",
      className,
    )}
  >
    {children ?? <span className="sr-only">Actions</span>}
  </th>
);
export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
  <td className={cn("border-b border-line px-4 py-3 align-middle", className)}>{children}</td>
);
