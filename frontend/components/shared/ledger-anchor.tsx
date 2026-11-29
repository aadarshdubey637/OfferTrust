"use client";

import { Eyebrow } from "@/components/ui/eyebrow";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { describeError } from "@/lib/api/client";
import { Ledger } from "@/lib/api/endpoints";
import type { LedgerCheckpoint, LedgerVerdict } from "@/lib/api/types";

const VERDICT_TEXT: Record<LedgerVerdict["status"], string> = {
  INTACT: "Intact: no audit record up to this checkpoint has been changed or removed.",
  TAMPERED: "Tampered: the ledger no longer matches this checkpoint.",
  UNKNOWN_SEQUENCE: "Not found: the ledger has no entry with this sequence number.",
  INVALID_SIGNATURE: "Invalid: this checkpoint was not signed by OfferTrust, or it was edited.",
};

/** Parse pasted checkpoint JSON; returns null when required fields are missing. */
export function parseCheckpoint(text: string): LedgerCheckpoint | null {
  try {
    const v = JSON.parse(text) as Partial<LedgerCheckpoint>;
    const ok =
      typeof v.sequence === "number" &&
      typeof v.head_hash === "string" &&
      typeof v.anchored_at === "string" &&
      typeof v.key_id === "string" &&
      typeof v.signature === "string";
    return ok ? (v as LedgerCheckpoint) : null;
  } catch {
    return null;
  }
}

/**
 * Blockchain-style anchoring of the hash-chained audit trail: get a signed checkpoint,
 * keep it anywhere outside OfferTrust, and later check that history was not rewritten.
 */
export function LedgerAnchor() {
  const [checkpoint, setCheckpoint] = useState<LedgerCheckpoint | null>(null);
  const [pasted, setPasted] = useState("");
  const [verdict, setVerdict] = useState<LedgerVerdict | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const fetchCheckpoint = () =>
    run(async () => {
      const cp = await Ledger.checkpoint();
      setCheckpoint(cp);
      setPasted(JSON.stringify(cp, null, 2));
      setVerdict(null);
    });

  const verify = () =>
    run(async () => {
      const cp = parseCheckpoint(pasted);
      if (!cp) {
        setVerdict(null);
        setMessage("Paste a checkpoint in the JSON format shown above.");
        return;
      }
      setVerdict(await Ledger.verify(cp));
    });

  return (
    <section aria-labelledby="ledger-title" className="mt-12 rounded-2xl border border-line bg-white p-6 text-left">
      <Eyebrow className="mb-1.5">Audit integrity</Eyebrow>
      <h2 id="ledger-title" className="flex items-center gap-2 font-display text-2xl leading-tight text-ink">
        <Link2 className="h-5 w-5 text-brand" aria-hidden="true" /> Tamper-evident ledger
      </h2>
      <p className="mt-1 text-sm text-slate">
        Every action on OfferTrust is written to a hash-chained audit log. Save a signed checkpoint anywhere (email, a
        public post or a blockchain transaction) and check it later: if any earlier record was edited or deleted, the
        check fails. Checkpoints contain only a counter, a hash and a time, never personal data.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={fetchCheckpoint} loading={busy && !checkpoint}>
          Get signed checkpoint
        </Button>
        <Button onClick={verify} loading={busy && !!checkpoint} disabled={!pasted.trim()}>
          Verify checkpoint
        </Button>
      </div>
      <label htmlFor="ledger-json" className="mt-4 block text-sm font-medium text-ink">
        Checkpoint (JSON)
      </label>
      <Textarea
        id="ledger-json"
        value={pasted}
        onChange={(e) => setPasted(e.target.value)}
        spellCheck={false}
        className="mt-1 font-mono text-xs"
        placeholder='{"sequence": 42, "head_hash": "...", "anchored_at": "...", "key_id": "...", "signature": "..."}'
      />
      <div role="status" aria-live="polite" className="mt-3 text-sm">
        {verdict && (
          <p className={verdict.status === "INTACT" ? "font-medium text-brand" : "font-medium text-bad"}>
            {VERDICT_TEXT[verdict.status]} (sequence {verdict.sequence})
          </p>
        )}
        {message && <p className="text-bad">{message}</p>}
      </div>
    </section>
  );
}
