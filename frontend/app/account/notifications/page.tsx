"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { notificationHref } from "@/components/layout/notification-menu";
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Notifications } from "@/lib/api/endpoints";
import { timeAgo, titleCase } from "@/lib/format";
import { useMe, useNotifications } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const { data: me } = useMe();
  const [offset, setOffset] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { data, isLoading, error, refetch } = useNotifications({ limit: 15, offset, unread_only: unreadOnly });
  async function markAll() {
    await Promise.all((data?.items ?? []).filter((n) => !n.is_read).map((n) => Notifications.read(n.id)));
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Verification results, access requests, status changes and case updates."
        actions={
          <>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand"
                checked={unreadOnly}
                onChange={(e) => {
                  setUnreadOnly(e.target.checked);
                  setOffset(0);
                }}
              />{" "}
              Unread only
            </label>
            <Button variant="outline" size="sm" onClick={markAll}>
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
          </>
        }
      />
      <Card>
        <CardHeader
          eyebrow="Inbox"
          title={unreadOnly ? "Unread updates" : "All updates"}
          className="border-b border-line"
        />
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : data!.items.length === 0 ? (
          <EmptyState icon={<Bell className="h-6 w-6" />} title="No notifications" message="You're all caught up." />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {data!.items.map((n) => (
                <li key={n.id}>
                  <button
                    className={cn(
                      "flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-surface-subtle",
                      !n.is_read && "bg-info-soft/60",
                    )}
                    onClick={async () => {
                      if (!n.is_read) await Notifications.read(n.id).catch(() => null);
                      qc.invalidateQueries({ queryKey: ["notifications"] });
                      const h = me && notificationHref(n, me.role);
                      if (h) router.push(h);
                    }}
                  >
                    <span
                      className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.is_read ? "bg-dot-read" : "bg-info")}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-navy">{n.title}</span>
                      {n.body && <span className="block text-[13px] text-slate">{n.body}</span>}
                      <span className="text-xs text-slate">
                        {titleCase(n.type)} · {timeAgo(n.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination total={data!.total} limit={data!.limit} offset={data!.offset} onChange={setOffset} />
          </>
        )}
      </Card>
    </>
  );
}
