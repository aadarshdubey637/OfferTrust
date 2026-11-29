import { LanguageProvider } from "@/lib/i18n/language-provider";

/** Sign-in and register pages follow the EN/Hindi toggle; the signed-in app stays English. */
export default function AuthGroupLayout({ children }: { children: React.ReactNode }) {
  return <LanguageProvider>{children}</LanguageProvider>;
}
