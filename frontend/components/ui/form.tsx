import { cloneElement, forwardRef, isValidElement, useId } from "react";
import { cn } from "@/lib/utils";

// 8px radius, 1px border, visible focus ring. Placeholder (placeholder token) keeps >= 4.5:1 on white.
const base =
  "w-full rounded-lg border border-line bg-white px-3 text-sm text-ink placeholder:text-placeholder transition-colors hover:border-line-strong focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:bg-muted disabled:text-slate aria-[invalid=true]:border-bad aria-[invalid=true]:ring-bad/20";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...p },
  ref,
) {
  return <input ref={ref} className={cn(base, "h-10", className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...p }, ref) {
    return <textarea ref={ref} className={cn(base, "min-h-24 py-2.5", className)} {...p} />;
  },
);
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...p },
  ref,
) {
  return (
    <select ref={ref} className={cn(base, "h-10 pr-8", className)} {...p}>
      {children}
    </select>
  );
});

export function Field({
  label,
  error,
  hint,
  children,
  required,
  htmlFor,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  required?: boolean;
  htmlFor?: string;
}) {
  const autoId = useId();
  const id = htmlFor ?? autoId;
  // Link the label to the control even when the caller did not pass an id.
  const control =
    isValidElement<{ id?: string }>(children) && !children.props.id && !htmlFor
      ? cloneElement(children, { id })
      : children;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-bad" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {control}
      {hint && !error && <p className="text-xs text-slate">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
