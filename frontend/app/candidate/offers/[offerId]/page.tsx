"use client";

import { use } from "react";
import { OfferDetailView } from "@/components/shared/offer-detail";

export default function Page({ params }: { params: Promise<{ offerId: string }> }) {
  const { offerId } = use(params);
  return <OfferDetailView offerId={offerId} mode="candidate" />;
}
