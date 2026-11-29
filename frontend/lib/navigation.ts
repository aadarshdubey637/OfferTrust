import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  FileCheck2,
  FileSearch,
  FileText,
  Flag,
  Gavel,
  Home,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ListChecks,
  PlusCircle,
  ScrollText,
  Scale,
  ScanSearch,
  Search,
  ShieldCheck,
  ShieldQuestion,
  UploadCloud,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/api/types";
import type { AppDict } from "@/lib/i18n/app-en";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}
export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const ROLE_HOME: Record<Role, string> = {
  CANDIDATE: "/candidate/dashboard",
  HR: "/hr/dashboard",
  COMPANY_ADMIN: "/company/dashboard",
  PLACEMENT_COORDINATOR: "/coordinator/dashboard",
  VERIFICATION_ADMIN: "/admin/dashboard",
  SUPER_ADMIN: "/admin/dashboard",
};

export const ROLE_LABEL: Record<Role, string> = {
  CANDIDATE: "Candidate",
  HR: "HR professional",
  COMPANY_ADMIN: "Company admin",
  PLACEMENT_COORDINATOR: "Placement coordinator",
  VERIFICATION_ADMIN: "Verification admin",
  SUPER_ADMIN: "Super admin",
};

const account: NavSection = {
  title: "Account",
  items: [
    { label: "Notifications", href: "/account/notifications", icon: Bell },
    { label: "Profile & settings", href: "/account/profile", icon: UserCircle },
  ],
};

export const NAV: Record<Role, NavSection[]> = {
  CANDIDATE: [
    {
      items: [
        { label: "Dashboard", href: "/candidate/dashboard", icon: LayoutDashboard },
        { label: "My offers", href: "/candidate/offers", icon: FileText },
        { label: "Upload offer", href: "/candidate/upload", icon: UploadCloud },
        { label: "Credentials", href: "/candidate/credentials", icon: ShieldCheck },
        { label: "Verified offers", href: "/candidate/directory", icon: Landmark },
      ],
    },
    {
      title: "Privacy and insight",
      items: [
        { label: "Consent center", href: "/candidate/consent", icon: KeyRound },
        { label: "Compare & benchmarks", href: "/candidate/compare", icon: Scale },
        { label: "Fraud reports", href: "/candidate/reports", icon: Flag },
      ],
    },
    account,
  ],
  HR: [
    {
      items: [
        { label: "Dashboard", href: "/hr/dashboard", icon: LayoutDashboard },
        { label: "Verify a credential", href: "/hr/verification", icon: ScanSearch },
        { label: "Candidate check", href: "/hr/candidates", icon: Search },
        { label: "Verified offers", href: "/hr/directory", icon: Landmark },
        { label: "Verification history", href: "/hr/requests", icon: ClipboardList },
        { label: "Consent requests", href: "/hr/consent", icon: KeyRound },
      ],
    },
    {
      title: "Workspace",
      items: [
        { label: "Organization", href: "/hr/organization", icon: Building2 },
        { label: "Fraud reports", href: "/hr/reports", icon: Flag },
      ],
    },
    account,
  ],
  COMPANY_ADMIN: [
    {
      items: [
        { label: "Dashboard", href: "/company/dashboard", icon: LayoutDashboard },
        { label: "Offers", href: "/company/offers", icon: FileText },
        { label: "Issue an offer", href: "/company/offers/create", icon: PlusCircle },
        { label: "Credentials", href: "/company/credentials", icon: ShieldCheck },
      ],
    },
    {
      title: "Organization",
      items: [
        { label: "Verification status", href: "/company/verification", icon: FileCheck2 },
        { label: "Members", href: "/company/members", icon: Users },
        { label: "Verify a credential", href: "/hr/verification", icon: ScanSearch },
        { label: "Consent requests", href: "/hr/consent", icon: KeyRound },
        { label: "Fraud reports", href: "/hr/reports", icon: Flag },
      ],
    },
    account,
  ],
  VERIFICATION_ADMIN: [],
  SUPER_ADMIN: [],
  PLACEMENT_COORDINATOR: [
    { items: [{ label: "Placement overview", href: "/coordinator/dashboard", icon: Landmark }] },
    account,
  ],
};

const adminNav: NavSection[] = [
  {
    items: [
      { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
      { label: "Verification queue", href: "/admin/verifications", icon: ListChecks },
      { label: "Organizations", href: "/admin/organizations", icon: Building2 },
    ],
  },
  {
    title: "Trust and safety",
    items: [
      { label: "Fraud reports", href: "/admin/fraud", icon: Flag },
      { label: "Investigations", href: "/admin/investigations", icon: FileSearch },
      { label: "Appeals", href: "/admin/appeals", icon: Gavel },
      { label: "Restricted records", href: "/admin/blacklist", icon: ShieldQuestion },
    ],
  },
  {
    title: "Insight",
    items: [
      { label: "Analytics", href: "/admin/analytics", icon: BarChart3 },
      { label: "Audit trail", href: "/admin/audit", icon: ScrollText },
    ],
  },
  account,
];
NAV.VERIFICATION_ADMIN = adminNav;
NAV.SUPER_ADMIN = adminNav;

export const HOME_ICON = Home;

/** Translated nav item label (labels above are the English keys; hrefs never change). */
export function navLabel(t: AppDict, label: string): string {
  return (t.nav.items as Readonly<Record<string, string>>)[label] ?? label;
}

/** Translated sidebar section title. */
export function sectionLabel(t: AppDict, title: string): string {
  return (t.nav.sections as Readonly<Record<string, string>>)[title] ?? title;
}
