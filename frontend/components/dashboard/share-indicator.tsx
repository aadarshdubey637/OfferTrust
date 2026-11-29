import type { ShareState } from "@/lib/candidate-dashboard";
import { cn } from "@/lib/utils";

const LABEL: Record<ShareState, string> = { shared: "Shared", partial: "Partly shared", none: "Not shared" };

/**
 * Read-only, switch-shaped indicator of whether a field is visible under an active consent grant.
 * It is not a control: it renders `role="img"` with an `aria-label`, plus a visible text label.
 */
export function ShareIndicator({ state }: { state: ShareState }) {
  const on = state !== "none";
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn("text-xs font-medium", on ? "text-ok" : "text-slate")} aria-hidden="true">
        {LABEL[state]}
      </span>
      <span
        role="img"
        aria-label={LABEL[state]}
        className={cn(
          "relative inline-block h-5 w-9 shrink-0 rounded-full",
          state === "shared" ? "bg-forest" : state === "partial" ? "bg-chart-variable" : "bg-switch-off",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all",
            state === "shared" ? "left-[18px]" : state === "partial" ? "left-[10px]" : "left-0.5",
          )}
        />
      </span>
    </span>
  );
}
