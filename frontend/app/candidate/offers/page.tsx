"use client";

import { FileText, Upload } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { OffersTable } from "@/components/shared/offers-table";
import { EmptyState, PageHeader } from "@/components/shared/page";
import { LinkButtonClass } from "@/components/ui/button";

function Inner() {
  const sp = useSearchParams();
  const q = sp.get("q") ?? "";
  const v = sp.get("verification") ?? "";
  return (
    <>
      <PageHeader
        title="My offers"
        subtitle="Every offer you've uploaded or received, with its lifecycle and verification state."
        actions={
          <Link href="/candidate/upload" className={LinkButtonClass("primary")}>
            <Upload className="h-4 w-4" /> Upload offer
          </Link>
        }
      />
      <OffersTable
        basePath="/candidate/offers"
        variant="candidate"
        initialQuery={q}
        initialVerification={v}
        empty={
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No offers have been uploaded yet"
            message="Upload an offer letter and we'll extract the details for you to confirm."
            action={
              <Link href="/candidate/upload" className={LinkButtonClass("primary", "sm")}>
                Upload an offer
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
