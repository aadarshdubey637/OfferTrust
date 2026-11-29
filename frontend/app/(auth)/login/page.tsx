"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Info } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Me } from "@/lib/api/endpoints";
import { ROLE_HOME } from "@/lib/navigation";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
type V = z.infer<typeof schema>;

const DEMO = [
  ["Candidate", "priya@demo.offertrust.dev"],
  ["HR (verifier)", "vera@globex.demo"],
  ["Company admin", "admin@acme.demo"],
  ["Company HR", "rahul@acme.demo"],
  ["Reviewer", "reviewer1@offertrust.demo"],
  ["Reviewer 2", "reviewer2@offertrust.demo"],
  ["Super admin", "super@offertrust.demo"],
];

function LoginForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/warmup").catch(() => null); // start waking the API while the user types
  }, []);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<V>({ resolver: zodResolver(schema) });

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
        res.status === 401
          ? "Incorrect email or password."
          : res.status === 429
            ? "Too many attempts. Please wait a few minutes."
            : (d?.error?.message ?? "Sign-in failed."),
      );
      return;
    }
    qc.clear();
    const me = await Me.get();
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : ROLE_HOME[me.role]);
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your OfferTrust workspace."
      footer={
        <>
          New to OfferTrust?{" "}
          <Link href="/register" className="font-medium text-brand hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {params.get("expired") && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg bg-warn-soft p-3 text-sm text-warn-ink">
          <Info className="h-4 w-4" /> Your session expired. Please sign in again.
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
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
              aria-label={show ? "Hide password" : "Show password"}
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
          Sign in
        </Button>
        <p className="text-center text-xs text-slate">
          Forgot your password? Password reset isn&apos;t available yet — contact your administrator.
        </p>
      </form>
      {process.env.NEXT_PUBLIC_SHOW_DEMO === "true" && (
        <div className="mt-5 rounded-xl border border-dashed border-line bg-white p-3.5">
          <p className="text-xs font-semibold text-slate">Development demo accounts</p>
          <p className="mt-1 text-xs text-slate">
            Seeded by the backend (password <code className="font-mono">DemoPass!2026</code>). Click to fill.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO.map(([label, email]) => (
              <button
                key={email}
                type="button"
                onClick={() => {
                  setValue("email", email);
                  setValue("password", "DemoPass!2026");
                }}
                className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-muted"
              >
                {label}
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
