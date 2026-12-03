import {
  Building2,
  Calendar,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  History,
  Import,
  Package,
  Receipt,
  ScanLine,
  User,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth";

/**
 * Navigation from Figma page 09: desktop sidebar grouped by work (D1, D5) and the phone tab bars (M2, T1).
 * Icons are lucide-react glyphs whose paths match the Figma SVGs exactly; the parent's home tab uses
 * public/icons/home.svg because the Figma glyph is the older lucide "home" (square door).
 */

export type NavKey =
  | "sessions"
  | "trials"
  | "registrations"
  | "students"
  | "payments"
  | "kiosk"
  | "import"
  | "branches"
  | "schedule"
  | "packages"
  | "users"
  | "queue"
  | "sales"
  | "audit";

export type CountKey = "registrations" | "payments";

export interface NavItem {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  count?: CountKey;
}

export interface NavGroup {
  key: "groupDaily" | "groupTools" | "groupAdmin";
  items: NavItem[];
}

const DAILY: NavGroup = {
  key: "groupDaily",
  items: [
    { href: "/staff/sessions", key: "sessions", icon: CalendarCheck },
    { href: "/staff/trials", key: "trials", icon: Calendar },
    { href: "/staff/registrations", key: "registrations", icon: ClipboardList, count: "registrations" },
    { href: "/staff/students", key: "students", icon: Users },
    { href: "/staff/payments", key: "payments", icon: Receipt, count: "payments" },
  ],
};

const KIOSK: NavItem = { href: "/kiosk", key: "kiosk", icon: ScanLine };
const IMPORT: NavItem = { href: "/admin/import", key: "import", icon: Import };

const ADMIN: NavGroup = {
  key: "groupAdmin",
  items: [
    { href: "/admin/branches", key: "branches", icon: Building2 },
    { href: "/admin/schedule", key: "schedule", icon: Calendar },
    { href: "/admin/packages", key: "packages", icon: Package },
    { href: "/admin/users", key: "users", icon: User },
    { href: "/admin/queue", key: "queue", icon: ClipboardList },
    { href: "/admin/sales", key: "sales", icon: FileSpreadsheet },
    IMPORT,
    { href: "/admin/audit", key: "audit", icon: History },
  ],
};

/** Sidebar groups per staff role. Branch managers keep student import (not drawn in D1, but they use it). */
export function navGroupsFor(role: Role): NavGroup[] {
  switch (role) {
    case "admin":
      return [DAILY, ADMIN];
    case "branch_manager":
      return [DAILY, { key: "groupTools", items: [KIOSK, IMPORT] }];
    case "teacher":
      return [DAILY, { key: "groupTools", items: [KIOSK] }];
    default:
      return [];
  }
}

export type TabKey = "tabStudents" | "tabCard" | "tabRegister" | "tabClassesToday" | "tabTrials" | "tabStaffStudents";

export interface TabItem {
  href: string;
  key: TabKey;
  /** lucide icon, or "home" for the Figma home glyph in public/icons/home.svg */
  icon: LucideIcon | "home";
}

/** Parent tab bar (M2) and teacher tab bar (T1). Other roles have no tab bar. */
export function tabsFor(role: Role): TabItem[] {
  if (role === "customer") {
    return [
      { href: "/portal", key: "tabStudents", icon: "home" },
      { href: "/portal/card", key: "tabCard", icon: CreditCard },
      { href: "/register", key: "tabRegister", icon: UserPlus },
    ];
  }
  if (role === "teacher") {
    return [
      { href: "/staff/sessions", key: "tabClassesToday", icon: CalendarCheck },
      { href: "/staff/trials", key: "tabTrials", icon: ClipboardList },
      { href: "/staff/students", key: "tabStaffStudents", icon: Users },
    ];
  }
  return [];
}

/** True when `href` is the most specific item matching `pathname` among `all`. */
export function isActive(pathname: string, href: string, all: string[]): boolean {
  if (pathname === href) return true;
  if (!pathname.startsWith(href + "/")) return false;
  return !all.some((other) => other.length > href.length && (pathname === other || pathname.startsWith(other + "/")));
}
