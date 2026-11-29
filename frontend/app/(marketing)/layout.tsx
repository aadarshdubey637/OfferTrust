import { LanguageChooser } from "@/components/shared/language-switch";
import { LanguageProvider } from "@/lib/i18n/language-provider";

/** Landing page: EN/Hindi copy plus the first-visit, non-blocking language chooser. */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      {children}
      <LanguageChooser />
    </LanguageProvider>
  );
}
