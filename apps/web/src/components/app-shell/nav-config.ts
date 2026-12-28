import {
  Bell,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarOff,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  History,
  Import,
  Megaphone,
  Package,
  PhoneCall,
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
  | "holidays"
  | "packages"
  | "users"
  | "queue"
  | "sales"
  | "audit"
  | "followUp"
  | "notices";

export type CountKey = "registrations" | "payments" | "followUp";

export interface NavItem {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  count?: CountKey;
  /** Collapsible part of its group (the owner's menu only). */
  fold?: FoldKey;
}

export type FoldKey = "foldSettings" | "foldReports";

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

/** MVP3b (D3e): every staff role calls children on the follow-up list and, since MVP3b.2, posts notices (the manager role was merged into the teacher). */
const FOLLOW_UP: NavItem = { href: "/staff/follow-up", key: "followUp", icon: PhoneCall, count: "followUp" };
const NOTICES: NavItem = { href: "/staff/notices", key: "notices", icon: Megaphone };

function daily(withNotices: boolean): NavGroup {
  return { key: "groupDaily", items: [...DAILY.items, FOLLOW_UP, ...(withNotices ? [NOTICES] : [])] };
}

const KIOSK: NavItem = { href: "/kiosk", key: "kiosk", icon: ScanLine };
const IMPORT: NavItem = { href: "/admin/import", key: "import", icon: Import, fold: "foldReports" };

const ADMIN: NavGroup = {
  key: "groupAdmin",
  items: [
    { href: "/admin/branches", key: "branches", icon: Building2, fold: "foldSettings" },
    { href: "/admin/schedule", key: "schedule", icon: Calendar, fold: "foldSettings" },
    { href: "/admin/holidays", key: "holidays", icon: CalendarOff, fold: "foldSettings" },
    { href: "/admin/packages", key: "packages", icon: Package, fold: "foldSettings" },
    { href: "/admin/users", key: "users", icon: User, fold: "foldSettings" },
    { href: "/admin/queue", key: "queue", icon: ClipboardList, fold: "foldReports" },
    { href: "/admin/sales", key: "sales", icon: FileSpreadsheet, fold: "foldReports" },
    IMPORT,
    { href: "/admin/audit", key: "audit", icon: History, fold: "foldReports" },
  ],
};

/** Sidebar groups per staff role. Teachers post notices since MVP3b.2; student import is the owner's again since MVP3b.3. */
export function navGroupsFor(role: Role): NavGroup[] {
  switch (role) {
    case "admin":
      return [daily(true), ADMIN];
    case "teacher":
      return [daily(true), { key: "groupTools", items: [KIOSK] }];
    default:
      return [];
  }
}

/** A group's items in runs of the same fold, in menu order; `fold: null` renders without a toggle. */
export function navSections(items: NavItem[]): { fold: FoldKey | null; items: NavItem[] }[] {
  const sections: { fold: FoldKey | null; items: NavItem[] }[] = [];
  for (const item of items) {
    const fold = item.fold ?? null;
    const last = sections.at(-1);
    if (last && last.fold === fold) last.items.push(item);
    else sections.push({ fold, items: [item] });
  }
  return sections;
}

/** The fold that holds the current page, which the menu opens by itself. */
export function activeFold(items: NavItem[], pathname: string): FoldKey | null {
  return items.find((i) => pathname === i.href || pathname.startsWith(i.href + "/"))?.fold ?? null;
}

export type TabKey = "tabStudents" | "tabCard" | "tabNotices" | "tabRegister" | "tabClassesToday" | "tabTrials" | "tabStaffStudents";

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
      { href: "/portal/notices", key: "tabNotices", icon: Bell },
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
