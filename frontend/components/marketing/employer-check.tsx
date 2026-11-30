"use client";

import { BadgeCheck, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SectionHeading, cardClass } from "@/components/marketing/section-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { normalizeDomain } from "@/lib/employer";
import { useLanguage } from "@/lib/i18n/language-provider";
import { cn } from "@/lib/utils";

const TEXT = {
  en: {
    eyebrow: "Is this company real?",
    title: "Check an employer before you trust the offer",
    intro:
      "Type the company's website or the recruiter's email domain. We show whether it is a verified employer on OfferTrust.",
    label: "Company website or email",
    go: "Check employer",
    invalid: "Enter a valid website or email, for example acme.demo or hr@acme.demo.",
    hint: "Not verified here? That does not mean fake, but confirm it another way before sharing documents or money.",
  },
  hi: {
    eyebrow: "क्या यह कंपनी असली है?",
    title: "ऑफ़र पर भरोसा करने से पहले कंपनी जाँचें",
    intro: "कंपनी की वेबसाइट या रिक्रूटर के ईमेल का डोमेन लिखें। हम बताएँगे कि वह OfferTrust पर वेरिफ़ाइड एम्प्लॉयर है या नहीं।",
    label: "कंपनी की वेबसाइट या ईमेल",
    go: "कंपनी जाँचें",
    invalid: "सही वेबसाइट या ईमेल लिखें, जैसे acme.demo या hr@acme.demo।",
    hint: "यहाँ वेरिफ़ाइड नहीं है? इसका मतलब नकली नहीं, पर दस्तावेज़ या पैसे देने से पहले किसी और तरीके से पुष्टि करें।",
  },
} as const;

/** Landing-page lookup: opens the public Trust Profile of a verified employer from a domain, URL or email. */
export function EmployerCheckSection() {
  const { lang } = useLanguage();
  const t = TEXT[lang];
  const router = useRouter();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const domain = normalizeDomain(value);
    setInvalid(!domain);
    if (domain) router.push(`/employers/${encodeURIComponent(domain)}`);
  };

  return (
    <section id="employer-check" aria-labelledby="employer-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading eyebrow={t.eyebrow} title={t.title} id="employer-title" intro={t.intro} />
      <form onSubmit={submit} className={cn(cardClass, "mx-auto mt-8 max-w-3xl hover:translate-y-0")} noValidate>
        <label htmlFor="employer-input" className="flex items-center gap-2 text-sm font-medium text-ink">
          <BadgeCheck className="h-4 w-4 text-brand" aria-hidden="true" /> {t.label}
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
              aria-hidden="true"
            />
            <Input
              id="employer-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="acme.demo"
              aria-invalid={invalid}
              aria-describedby={invalid ? "employer-error" : undefined}
              className="h-11 pl-9"
            />
          </div>
          <Button type="submit" size="lg">
            {t.go}
          </Button>
        </div>
        <div role="status" aria-live="polite">
          {invalid && (
            <p id="employer-error" className="mt-3 text-sm font-medium text-bad">
              {t.invalid}
            </p>
          )}
        </div>
        <p className="mt-3 text-xs text-slate">{t.hint}</p>
      </form>
    </section>
  );
}
