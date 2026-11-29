import Link from "next/link";
import { AuthLayout } from "@/components/auth/auth-layout";

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Self-service reset isn't available yet."
      footer={
        <Link href="/login" className="font-medium text-brand hover:underline">
          Back to sign in
        </Link>
      }
    >
      <p className="rounded-xl border border-line bg-white p-4 text-sm text-slate">
        The OfferTrust backend does not expose a password-reset or email-verification flow yet, so this feature is
        currently unavailable. Please contact your organization administrator or the OfferTrust team to reset your
        password.
      </p>
    </AuthLayout>
  );
}
