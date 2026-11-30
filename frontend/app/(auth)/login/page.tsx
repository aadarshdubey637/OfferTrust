"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Info } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Me } from "@/lib/api/endpoints";
import { DEMO_EMAILS, demoEmailFor, isDemoMode } from "@/lib/demo";
import type { Dict } from "@/lib/i18n/en";
import { useT } from "@/lib/i18n/language-provider";
import { ROLE_HOME } from "@/lib/navigation";

/** Client-side validation with messages in the current language. */
const makeSchema = (t: Dict["login"]) =>
  z.object({
    email: z.string().email(t.invalidEmail),
    password: z.string().min(1, t.enterPassword),
  });
type V = z.infer<ReturnType<typeof makeSchema>>;

const DEMO_PASSWORD = "DemoPass!2026";

function LoginForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const [show, setShow] = useState(false);
  const t = useT().login;
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/warmup").catch(() => null); // start waking the API while the user types
  }, []);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<V>({ resolver: zodResolver(makeSchema(t)) });

  async function onSubmit(v: V) {
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(v),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => null);
      setError(
        res.status === 401 ? t.badCredentials : res.status === 429 ? t.tooMany : (d?.error?.message ?? t.failed),
      );
      return;
    }
    qc.clear();
    const me = await Me.get();
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : ROLE_HOME[me.role]);
  }

  /** Demo mode only: fill the form with a seeded account and sign in through the normal flow. */
  function signInAsDemo(email: string) {
    setValue("email", email);
    setValue("password", DEMO_PASSWORD);
    void handleSubmit(onSubmit)();
  }

  // `/login?demo=candidate|hr|company|admin` signs in once; unknown values are ignored.
  const demoParam = params.get("demo");
  const autoDemoDone = useRef(false);
  useEffect(() => {
    const email = isDemoMode() ? demoEmailFor(demoParam) : null;
    if (!email || autoDemoDone.current) return;
    autoDemoDone.current = true;
    signInAsDemo(email);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per demo value; signInAsDemo is stable in effect
  }, [demoParam]);

  return (
    <AuthLayout
      title={t.title}
      subtitle={t.subtitle}
      footer={
        <>
          {t.newHere}{" "}
          <Link href="/register" className="font-medium text-brand hover:underline">
            {t.createAccount}
          </Link>
        </>
      }
    >
      {params.get("expired") && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-warn-soft p-3 text-sm text-warn-ink">
          <Info className="h-4 w-4" /> {t.expired}
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label={t.email} htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label={t.password} htmlFor="password" error={errors.password?.message}>
          <div className="relative">
            <Input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              className="pr-10"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? t.hidePassword : t.showPassword}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate hover:bg-muted"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm font-medium text-bad">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {t.submit}
        </Button>
        <p className="text-center text-xs text-slate">{t.forgot}</p>
      </form>
      {isDemoMode() && (
        <div className="mt-5 rounded-xl border border-dashed border-line bg-white p-3.5">
          <p className="text-xs font-semibold text-slate">{t.demoTitle}</p>
          <p className="mt-1 text-xs text-slate">
            {t.demoBefore} <code className="font-mono">{DEMO_PASSWORD}</code>
            {t.demoAfter}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_EMAILS.map((email, i) => (
              <button
                key={email}
                type="button"
                disabled={isSubmitting}
                onClick={() => signInAsDemo(email)}
                className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t.demoRoles[i]}
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
