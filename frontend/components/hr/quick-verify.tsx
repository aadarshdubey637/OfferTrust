"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ScanSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Result } from "@/components/hr/verify-result";
import { Button } from "@/components/ui/button";
import { CardBody } from "@/components/ui/card";
import { Drawer } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { Credentials } from "@/lib/api/endpoints";
import type { VerifyResponse } from "@/lib/api/types";
import { useActiveOrg } from "@/lib/hooks/org";
import { useAction } from "@/lib/hooks/queries";
import { useAppT } from "@/lib/i18n/language-provider";

const DEFAULT_CLAIMS = ["ISSUER", "CREDENTIAL_VALIDITY", "OFFER_STATUS", "DOCUMENT_INTEGRITY", "REVOCATION"];

/**
 * Inline "Verify a credential" panel. The result opens in a side drawer so the
 * recruiter never leaves the dashboard; advanced claim selection lives on the full page.
 */
export function QuickVerify() {
  const qc = useQueryClient();
  const t = useAppT().hr.quick;
  const { active } = useActiveOrg();
  const [cid, setCid] = useState("");
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const verify = useAction<void, VerifyResponse>(
    () =>
      Credentials.verify({
        credential_id: cid.trim().toUpperCase(),
        requested_claims: DEFAULT_CLAIMS,
        verification_context: "recruitment",
        organization_id: active?.id,
      }),
    {
      onSuccess: (r) => {
        setResult(r);
        qc.invalidateQueries({ queryKey: ["verification-requests"] });
      },
    },
  );
  return (
    <CardBody>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (cid.trim()) verify.mutate();
        }}
      >
        <Input
          value={cid}
          onChange={(e) => setCid(e.target.value)}
          placeholder="OTC-2026-…"
          aria-label="Credential ID"
          className="font-mono"
        />
        <Button type="submit" loading={verify.isPending} disabled={!cid.trim()}>
          <ScanSearch className="h-4 w-4" /> {t.verify}
        </Button>
      </form>
      <p className="mt-3 text-xs text-slate">
        {t.hint}{" "}
        <Link
          href={`/hr/verification${cid.trim() ? `?credential=${encodeURIComponent(cid.trim())}` : ""}`}
          className="font-medium text-brand underline"
        >
          {t.full}
        </Link>
        .
      </p>
      <Drawer
        open={result !== null}
        onClose={() => setResult(null)}
        title={t.result}
        description={result ? t.credential(result.credential_id) : undefined}
      >
        {/* i18n boundary: the claim result rows (shared with the full verifier) stay English. */}
        {result && <Result r={result} />}
      </Drawer>
    </CardBody>
  );
}
