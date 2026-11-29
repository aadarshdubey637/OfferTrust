"use client";

import { DirectoryView } from "@/components/shared/directory-view";

export default function Page() {
  return (
    <DirectoryView
      title="Verified offers"
      subtitle="Roles at participating companies whose offers have been verified. Aggregate only: no candidate information is ever shown."
    />
  );
}
