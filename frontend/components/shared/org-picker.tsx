"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { OrgBadge } from "@/components/shared/status";
import { Input } from "@/components/ui/form";
import { Orgs } from "@/lib/api/endpoints";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import type { Organization } from "@/lib/api/types";

/**
 * Debounced organization search with single-select results.
 * `onChange` receives the organization id (or null when deselected) and the organization record.
 */
export function OrgPicker({
  value,
  onChange,
  placeholder = "Search the issuing company by name",
  emptyHint,
}: {
  value: string | null;
  onChange: (id: string | null, org?: Organization) => void;
  placeholder?: string;
  emptyHint?: string;
}) {
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q);
  const { data, isFetching } = useQuery({
    queryKey: ["org-search", dq],
    queryFn: () => Orgs.list({ q: dq, limit: 6 }),
    enabled: dq.length >= 2,
  });
  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
          aria-hidden="true"
        />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="pl-9"
          aria-label="Search organizations"
        />
      </div>
      {isFetching && <p className="mt-2 text-xs text-slate">Searching…</p>}
      {data && data.items.length === 0 && (
        <p className="mt-2 text-xs text-slate">{emptyHint ?? "No registered organization matches."}</p>
      )}
      <ul className="mt-2 space-y-1.5">
        {data?.items.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              onClick={() => onChange(value === o.id ? null : o.id, o)}
              aria-pressed={value === o.id}
              className={cn(
                "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm",
                value === o.id ? "border-brand bg-brand-soft" : "border-line bg-white hover:bg-muted",
              )}
            >
              <span>
                <span className="font-medium text-navy">{o.display_name}</span>
                <span className="ml-2 text-xs text-slate">{o.official_domain}</span>
              </span>
              <OrgBadge status={o.verification_status} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
