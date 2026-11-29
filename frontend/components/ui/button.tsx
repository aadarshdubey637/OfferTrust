import { Loader2 } from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

// Flat, solid buttons. 12px radius. `cream` and `onDark` are for the dark forest hero. Disabled state keeps readable contrast (opacity .5 on a solid fill).
const variants = {
  primary: "bg-brand text-white hover:bg-brand-hover",
  dark: "bg-ink text-white hover:bg-navy-2",
  outline: "bg-white text-ink border border-line hover:border-line-strong hover:bg-surface-soft",
  ghost: "text-ink hover:bg-muted",
  danger: "bg-bad text-white hover:bg-bad-hover",
  success: "bg-brand text-white hover:bg-brand-hover",
  soft: "bg-brand-soft text-brand hover:bg-brand-soft-hover",
  cream: "bg-cream text-forest hover:bg-white",
  onDark: "border border-white/50 text-white hover:bg-white/10",
} as const;
const sizes = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
  icon: "h-9 w-9",
} as const;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", loading, disabled, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});

export function LinkButtonClass(
  variant: keyof typeof variants = "primary",
  size: keyof typeof sizes = "md",
  extra?: string,
) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition-colors",
    variants[variant],
    sizes[size],
    extra,
  );
}
