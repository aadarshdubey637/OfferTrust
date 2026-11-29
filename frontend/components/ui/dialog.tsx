"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

function useNativeDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

function Header({ title, description, onClose }: Pick<Props, "title" | "description" | "onClose">) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 id="dlg-title" className="text-xl font-semibold text-ink">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-slate">{description}</p>}
      </div>
      <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate hover:bg-muted">
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

/** Accessible modal on the native <dialog> element (focus trap, Esc, inert background). Solid surface; shadow is allowed on overlays. */
export function Dialog({ open, onClose, title, description, children, className }: Props) {
  const ref = useNativeDialog(open);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="dlg-title"
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-lg rounded-card border border-line bg-white p-0 shadow-pop",
        className,
      )}
    >
      {open && (
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <Header title={title} description={description} onClose={onClose} />
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Same behaviour as Dialog, anchored to the right edge (full height). Use for detail panels and long forms. */
export function Drawer({ open, onClose, title, description, children, className }: Props) {
  const ref = useNativeDialog(open);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="dlg-title"
      className={cn(
        "m-0 ml-auto h-dvh max-h-none w-full max-w-md border-l border-line bg-white p-0 shadow-pop",
        className,
      )}
    >
      {open && (
        <div className="h-full overflow-y-auto p-6">
          <Header title={title} description={description} onClose={onClose} />
          {children}
        </div>
      )}
    </dialog>
  );
}
