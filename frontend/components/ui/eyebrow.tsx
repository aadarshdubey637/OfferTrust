import { cn } from "@/lib/utils";

/**
 * Small uppercase, letter-spaced label shown above a title ("VERIFIED OFFERS").
 * `tone="light"` is for dark forest surfaces (gold, 5.4:1); the default amber is 5.2:1 on cream and 5.9:1 on white.
 */
export function Eyebrow({
  children,
  tone = "default",
  className,
  as: Tag = "p",
}: {
  children: React.ReactNode;
  tone?: "default" | "light";
  className?: string;
  as?: "p" | "span" | "div";
}) {
  return (
    <Tag
      className={cn(
        "text-[11px] font-bold uppercase tracking-[0.14em]",
        tone === "light" ? "text-gold" : "text-eyebrow",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
