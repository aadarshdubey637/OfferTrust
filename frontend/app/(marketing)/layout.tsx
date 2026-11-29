import { LanguageChooser } from "@/components/shared/language-switch";

/** Landing page: adds the first-visit, non-blocking language chooser (provider is app-wide). */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <LanguageChooser />
    </>
  );
}
