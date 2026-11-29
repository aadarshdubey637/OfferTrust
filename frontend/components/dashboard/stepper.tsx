import { Check } from "lucide-react";
import type { StepperModel } from "@/lib/candidate-dashboard";
import { cn } from "@/lib/utils";

const STATE_TEXT = { done: "completed", current: "current step", todo: "not reached" } as const;

/**
 * Horizontal lifecycle stepper. Done = filled green circle with a tick, current = amber ring,
 * future = grey ring. Off-ramp states render as small pills below; the active one is emphasised.
 * Every state is also written out for screen readers.
 */
export function Stepper({ model, label = "Offer progress" }: { model: StepperModel; label?: string }) {
  return (
    <div>
      <ol aria-label={label} className="flex items-start">
        {model.steps.map((s, i) => (
          <li key={s.label} className="flex flex-1 flex-col items-center text-center last:flex-none sm:last:flex-1">
            <div className="flex w-full items-center">
              <span
                className={cn(
                  "h-0.5 flex-1",
                  i === 0 ? "bg-transparent" : s.state === "todo" ? "bg-line" : "bg-forest",
                )}
                aria-hidden="true"
              />
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full border-2",
                  s.state === "done" && "border-forest bg-forest text-white",
                  s.state === "current" && "border-warn bg-white",
                  s.state === "todo" && "border-line-strong bg-white",
                )}
                aria-hidden="true"
              >
                {s.state === "done" && <Check className="h-4 w-4" />}
                {s.state === "current" && <span className="h-2.5 w-2.5 rounded-full bg-warn" />}
              </span>
              <span
                className={cn(
                  "h-0.5 flex-1",
                  i === model.steps.length - 1
                    ? "bg-transparent"
                    : model.steps[i + 1].state === "todo"
                      ? "bg-line"
                      : "bg-forest",
                )}
                aria-hidden="true"
              />
            </div>
            <span className={cn("mt-2 text-sm", s.state === "todo" ? "text-slate" : "font-semibold text-ink")}>
              {s.label}
            </span>
            <span className={cn("text-xs", s.state === "current" ? "text-warn-ink" : "text-slate")}>
              {STATE_TEXT[s.state]}
            </span>
          </li>
        ))}
      </ol>
      {model.offRamps.length > 0 && (
        <ul aria-label="Other outcomes" className="mt-5 flex flex-wrap items-center gap-2">
          {model.offRamps.map((o) => (
            <li
              key={o.label}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-semibold",
                o.active ? "border-warn-line bg-warn-soft text-warn-ink" : "border-line bg-muted text-slate",
              )}
            >
              {o.label}
              {o.active && <span className="sr-only"> (current status)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
