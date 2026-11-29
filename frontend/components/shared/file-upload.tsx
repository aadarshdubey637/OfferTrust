"use client";

import { FileText, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024; // mirrors the backend default MAX_UPLOAD_BYTES; the backend remains authoritative

export function FileUpload({
  file,
  onFile,
  disabled,
}: {
  file: File | null;
  onFile: (f: File | null) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function pick(f: File | undefined) {
    setErr(null);
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".pdf") || (f.type && f.type !== "application/pdf"))
      return setErr("Only PDF files are accepted.");
    if (f.size > MAX_BYTES) return setErr(`File is larger than ${MAX_BYTES / 1024 / 1024} MB.`);
    onFile(f);
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-4">
        <span className="grid h-11 w-11 place-items-center rounded-lg bg-brand-soft text-brand">
          <FileText className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-navy">{file.name}</p>
          <p className="text-xs text-slate">{(file.size / 1024).toFixed(0)} KB · PDF</p>
        </div>
        {!disabled && (
          <button
            onClick={() => onFile(null)}
            aria-label="Remove file"
            className="rounded-md p-1.5 text-slate hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }
  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload offer letter PDF. Drag and drop or press Enter to browse."
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files[0]);
        }}
        className={cn(
          "cursor-pointer rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors",
          drag ? "border-brand bg-brand-soft" : "border-line bg-white hover:border-brand/50 hover:bg-info-faint",
        )}
      >
        <UploadCloud className="mx-auto h-9 w-9 text-brand" aria-hidden="true" />
        <p className="mt-3 text-[15px] font-medium text-navy">Drag & drop your offer letter</p>
        <p className="mt-1 text-sm text-slate">
          or <span className="font-medium text-brand">browse files</span> · PDF only, up to {MAX_BYTES / 1024 / 1024} MB
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Offer letter PDF file"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {err && (
        <p role="alert" className="mt-2 text-sm font-medium text-bad">
          {err}
        </p>
      )}
    </div>
  );
}
