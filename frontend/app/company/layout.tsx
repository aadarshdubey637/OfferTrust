import { AppShell } from "@/components/layout/app-shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppShell allow={["COMPANY_ADMIN"]}>{children}</AppShell>;
}
