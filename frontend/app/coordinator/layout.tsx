import { AppShell } from "@/components/layout/app-shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppShell allow={["PLACEMENT_COORDINATOR", "VERIFICATION_ADMIN", "SUPER_ADMIN"]}>{children}</AppShell>;
}
