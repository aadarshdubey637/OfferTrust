"use client";

import { FileText, PlusCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { OffersTable } from "@/components/shared/offers-table";
import { EmptyState, PageHeader } from "@/components/shared/page";
import { LinkButtonClass } from "@/components/ui/button";

function Inner() {
  const q = useSearchParams().get("q") ?? "";
  return (
    <>
      <PageHeader
        title="Offers"
        subtitle="Offers you issued and candidate-submitted offers that name your organization. Open one to confirm, amend or withdraw."
        actions={
          <Link href="/company/offers/create" className={LinkButtonClass("primary")}>
            <PlusCircle className="h-4 w-4" /> Issue an offer
          </Link>
        }
      />
      <OffersTable
        basePath="/company/offers"
        variant="company"
        initialQuery={q}
        empty={
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No offers yet"
            message="Issue your first offer, or wait for candidates to submit offers naming your organization."
            action={
              <Link href="/company/offers/create" className={LinkButtonClass("primary", "sm")}>
                Issue an offer
              </Link>
            }
          />
        }
      />
    </>
  );
}
export default function Page() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
