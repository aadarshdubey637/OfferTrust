"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Briefcase, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { ApiError, describeError } from "@/lib/api/client";
import { Auth, Me } from "@/lib/api/endpoints";
import { ROLE_HOME } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const schema = z.object({
  full_name: z.string().min(2, "Enter your full name").max(200),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(10, "Use at least 10 characters").max(128),
  role: z.enum(["CANDIDATE", "HR"]),
});
type V = z.infer<typeof schema>;

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<V>({ resolver: zodResolver(schema), defaultValues: { role: "CANDIDATE" } });
  const role = useWatch({ control, name: "role" });

  async function onSubmit(v: V) {
    setError(null);
    try {
      await Auth.register(v);
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === "EMAIL_EXISTS"
          ? "An account with this email already exists."
          : describeError(e),
      );
      return;
    }
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: v.email, password: v.password }),
    });
    if (!res.ok) return router.replace("/login");
    const me = await Me.get();
    router.replace(ROLE_HOME[me.role]);
  }

  const roles = [
    { id: "CANDIDATE" as const, icon: UserRound, title: "Candidate", desc: "Upload and verify my offers" },
    { id: "HR" as const, icon: Briefcase, title: "HR / Company", desc: "Verify offers & issue my own" },
  ];
  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start verifying offers in minutes."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink">I am a…</legend>
          <div className="grid grid-cols-2 gap-3">
            {roles.map((r) => (
              <button
                type="button"
                key={r.id}
                onClick={() => setValue("role", r.id)}
                aria-pressed={role === r.id}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors",
                  role === r.id
                    ? "border-brand bg-brand-soft ring-2 ring-brand/25"
                    : "border-line bg-white hover:bg-muted",
                )}
              >
                <r.icon className={cn("h-5 w-5", role === r.id ? "text-brand" : "text-slate")} aria-hidden="true" />
                <span className="mt-2 block text-sm font-semibold text-navy">{r.title}</span>
                <span className="text-xs text-slate">{r.desc}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate">
            Administrator and reviewer roles are granted by OfferTrust and can&apos;t be self-selected.
          </p>
        </fieldset>
        <Field label="Full name" htmlFor="full_name" error={errors.full_name?.message} required>
          <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...register("full_name")} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message} required>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          hint="At least 10 characters."
          required
        >
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...register("password")}
          />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm font-medium text-bad">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
