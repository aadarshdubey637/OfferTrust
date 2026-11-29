"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Notifications } from "@/lib/api/endpoints";
import type { Notification, Role } from "@/lib/api/types";
import { timeAgo } from "@/lib/format";
import { useNotifications } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";
import { cn } from "@/lib/utils";

export function notificationHref(n: Notification, role: Role): string | null {
  const admin = role === "VERIFICATION_ADMIN" || role === "SUPER_ADMIN";
  switch (n.resource_type) {
    case "offer":
      return role === "CANDIDATE"
        ? `/candidate/offers/${n.resource_id}`
        : role === "COMPANY_ADMIN"
          ? `/company/offers/${n.resource_id}`
          : null;
    case "consent":
      return role === "CANDIDATE" ? "/candidate/consent" : "/hr/consent";
    case "credential":
      return role === "CANDIDATE" ? "/candidate/credentials" : null;
    case "fraud_report":
      return role === "CANDIDATE"
        ? "/candidate/reports"
        : role === "HR" || role === "COMPANY_ADMIN"
          ? "/hr/reports"
          : null;
    case "investigation":
      return admin
        ? `/admin/investigations/${n.resource_id}`
        : role === "CANDIDATE"
          ? `/candidate/reports?appeal=${n.resource_id}`
          : `/hr/reports?appeal=${n.resource_id}`;
    case "appeal":
      return admin ? "/admin/appeals" : "/candidate/reports";
    case "organization":
      return role === "COMPANY_ADMIN" ? "/company/verification" : role === "HR" ? "/hr/organization" : null;
    default:
      return null;
  }
}

export function NotificationMenu({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const qc = useQueryClient();
  const { data } = useNotifications({ limit: 8 });
  const t = useAppT().notifications;
  const unread = data?.items.filter((n) => !n.is_read).length ?? 0;

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);

  async function markAll() {
    await Promise.all((data?.items ?? []).filter((n) => !n.is_read).map((n) => Notifications.read(n.id)));
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        className="relative grid h-11 w-11 place-items-center rounded-xl border border-line bg-white text-ink hover:border-line-strong"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span
            className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-warn ring-2 ring-white"
            aria-hidden="true"
          ></span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-display text-lg text-ink">{t.title}</p>
            {unread > 0 && (
              <button
                onClick={markAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" /> {t.markAll}
              </button>
            )}
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {data?.items.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate">{t.caughtUp}</li>}
            {(() => {
              const today = new Date().toDateString();
              const groups = [
                [t.today, data?.items.filter((n) => new Date(n.created_at).toDateString() === today) ?? []],
                [t.earlier, data?.items.filter((n) => new Date(n.created_at).toDateString() !== today) ?? []],
              ] as const;
              return groups
                .filter(([, l]) => l.length > 0)
                .map(([label, list]) => (
                  <li key={label}>
                    <p className="bg-surface-soft px-4 py-1.5 text-xs font-semibold text-slate">{label}</p>
                    <ul>
                      {list.map((n) => (
                        <li key={n.id}>
                          <button
                            className={cn(
                              "flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface-soft",
                              !n.is_read && "bg-info-soft/60",
                            )}
                            onClick={async () => {
                              if (!n.is_read) await Notifications.read(n.id).catch(() => null);
                              qc.invalidateQueries({ queryKey: ["notifications"] });
                              setOpen(false);
                              const href = notificationHref(n, role);
                              if (href) router.push(href);
                            }}
                          >
                            <span
                              className={cn(
                                "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                n.is_read ? "bg-transparent" : "bg-info",
                              )}
                              aria-hidden="true"
                            />
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-ink">
                                {n.title}
                                {!n.is_read && <span className="sr-only">{t.unread}</span>}
                              </span>
                              <span className="text-xs text-slate">{timeAgo(n.created_at)}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </li>
                ));
            })()}
          </ul>
          <Link
            href="/account/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-2.5 text-center text-[13px] font-medium text-brand hover:bg-surface-subtle"
          >
            {t.viewAll}
          </Link>
        </div>
      )}
    </div>
  );
}
