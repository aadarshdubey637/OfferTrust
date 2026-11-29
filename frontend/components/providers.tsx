"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api/client";

// Solid toasts with the same status palette as the badges (text + icon + colour).
const toastVars = {
  "--normal-bg": "#ffffff",
  "--normal-text": "#0f1b2d",
  "--normal-border": "#e3e8ef",
  "--success-bg": "#e6f3ef",
  "--success-text": "#0b6e5c",
  "--success-border": "#bcdcd3",
  "--error-bg": "#fdecea",
  "--error-text": "#b42318",
  "--error-border": "#f3c4bf",
  "--warning-bg": "#fdf3e1",
  "--warning-text": "#8a5a12",
  "--warning-border": "#efd9a8",
  "--info-bg": "#eaf0fe",
  "--info-text": "#1d4ed8",
  "--info-border": "#c8d7fb",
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
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
      <Toaster position="top-right" richColors closeButton theme="light" style={toastVars} />
    </QueryClientProvider>
  );
}
