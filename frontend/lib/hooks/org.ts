"use client";

import { useCallback, useState } from "react";
import { useMyOrganizations } from "@/lib/hooks/queries";

const KEY = "ot_active_org"; // a non-sensitive organization id only

/** The organization the user is currently working as (HR / company users may belong to several). */
export function useActiveOrg() {
  const q = useMyOrganizations();
  const [selected, setSelected] = useState<string | null>(() =>
    typeof window === "undefined" ? null : localStorage.getItem(KEY),
  );
  const orgs = q.data?.items ?? [];
  const active = orgs.find((o) => o.id === selected) ?? orgs[0] ?? null;
  const setActive = useCallback((id: string) => {
    localStorage.setItem(KEY, id);
    setSelected(id);
  }, []);
  return { orgs, active, setActive, isLoading: q.isLoading, error: q.error, refetch: q.refetch };
}
