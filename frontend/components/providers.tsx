"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api/client";
import { LanguageProvider } from "@/lib/i18n/language-provider";

// Solid toasts with the same status palette as the badges (text + icon + colour).
const toastVars = {
  "--normal-bg": "var(--color-white)",
  "--normal-text": "var(--color-ink)",
  "--normal-border": "var(--color-line)",
  "--success-bg": "var(--color-brand-soft)",
  "--success-text": "var(--color-brand)",
  "--success-border": "var(--color-brand-line)",
  "--error-bg": "var(--color-bad-soft)",
  "--error-text": "var(--color-bad)",
  "--error-border": "var(--color-bad-line)",
  "--warning-bg": "var(--color-warn-soft)",
  "--warning-text": "var(--color-warn-ink)",
  "--warning-border": "var(--color-warn-line)",
  "--info-bg": "var(--color-info-soft)",
  "--info-text": "var(--color-info)",
  "--info-border": "var(--color-info-line)",
  fontFamily: "var(--font-manrope), sans-serif",
  borderRadius: "12px",
} as React.CSSProperties;

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            // retry only transient failures, never auth/permission/validation errors
            retry: (count, err) => count < 2 && (!(err instanceof ApiError) || err.status === 0 || err.status >= 500),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </LanguageProvider>
      <Toaster position="top-right" richColors closeButton theme="light" style={toastVars} />
    </QueryClientProvider>
  );
}
