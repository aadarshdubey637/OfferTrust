"use client";

import { FileSearch, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SectionHeading, cardClass } from "@/components/marketing/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { describeError } from "@/lib/api/client";
import { ScamCheck } from "@/lib/api/endpoints";
import type { ScamCheckResult } from "@/lib/api/types";
import { useLanguage, type Lang } from "@/lib/i18n/language-provider";
import { LEVEL_TONE, SCAM_TEXT } from "@/lib/i18n/scam";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024;

/** Landing-page scam check: screen an offer-letter PDF without signing in. Nothing is stored. */
export function ScamCheckSection() {
  const { lang } = useLanguage();
  const t = SCAM_TEXT[lang];
  const [file, setFile] = useState<File | null>(null);
  const [sender, setSender] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScamCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = (f: File | null) => {
    setResult(null);
    const tooBig = !!f && f.size > MAX_BYTES;
    setError(tooBig ? "The file is larger than 5 MB." : null);
    setFile(f && !tooBig ? f : null);
  };

  const run = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await ScamCheck.run(file, sender));
    } catch (e) {
      setResult(null);
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="scam-check" aria-labelledby="scam-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading eyebrow={t.eyebrow} title={t.title} id="scam-title" intro={t.intro} />
      <div className={cn(cardClass, "mx-auto mt-8 max-w-3xl hover:translate-y-0")}>
        <label
          htmlFor="scam-file"
          className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line bg-surface-subtle p-4 hover:border-brand"
        >
          <FileSearch className="h-5 w-5 text-brand" aria-hidden="true" />
          <span className="text-sm font-medium text-ink">{file ? file.name : t.drop}</span>
          <input
            id="scam-file"
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
        </label>
        <label htmlFor="scam-sender" className="mt-4 block text-sm font-medium text-ink">
          {t.sender}
        </label>
        <Input
          id="scam-sender"
          type="email"
          value={sender}
          onChange={(e) => setSender(e.target.value)}
          className="mt-1"
          placeholder="hr@company.com"
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={run} disabled={!file} loading={busy}>
            {busy ? t.checking : t.run}
          </Button>
          <span className="text-xs text-slate">{t.privacy}</span>
        </div>
        <div role="status" aria-live="polite" className="mt-4">
          {error && <p className="rounded-lg bg-bad-soft p-3 text-sm font-medium text-bad">{error}</p>}
          {result && <ScamResult r={result} lang={lang} />}
        </div>
      </div>
    </section>
  );
}

function ScamResult({ r, lang }: { r: ScamCheckResult; lang: Lang }) {
  const t = SCAM_TEXT[lang];
  return (
    <div>
      <p
        className={cn("flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold", LEVEL_TONE[r.level])}
      >
        <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" /> {t.levels[r.level]}
      </p>
      {r.flags.length === 0 ? (
        <p className="mt-3 text-sm text-slate">{t.none}</p>
      ) : (
        <>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-eyebrow">{t.flagsTitle}</p>
          <ul className="mt-2 space-y-2">
            {r.flags.map((f) => (
              <li key={f.code} className="rounded-lg border border-line bg-white p-3 text-sm text-ink">
                <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold">
                  {t.severity[f.severity]}
                </span>
                {f.message}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 text-xs text-slate">{r.disclaimer}</p>
      <p className="mt-2 text-sm text-ink">
        {t.verify}{" "}
        <Link href="/verify" className="font-medium text-brand underline">
          {t.profile}
        </Link>
        .
      </p>
    </div>
  );
}
