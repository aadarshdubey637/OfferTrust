"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Admin } from "@/lib/api/endpoints";

export const usePendingOffers = (offset: number) =>
  useQuery({
    queryKey: ["admin", "pending-offers", offset],
    queryFn: () => Admin.pendingOffers({ limit: 10, offset }),
    placeholderData: keepPreviousData,
  });
