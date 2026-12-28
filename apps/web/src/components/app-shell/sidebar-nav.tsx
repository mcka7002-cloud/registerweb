"use client";

import { useState } from "react";
import { QueryLink } from "@/components/pending-nav";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { CountBadge } from "@/components/ui/status-pill";
import type { Role } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { activeFold, isActive, navGroupsFor, navSections, type CountKey, type FoldKey, type NavItem } from "./nav-config";

const ROW =
  "flex min-h-11 items-center gap-3 rounded-sm px-3 py-2.5 text-label transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";
const IDLE = "font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground";

/**
 * Sidebar navigation (Figma D1 / D5): groups with a 14 px label, items 44 px high with a 20 px icon and a 15 px label.
 * Active item: sunken fill, ink SemiBold. Counts show as a red badge.
 */
export function SidebarNav({
  role,
  counts,
  onNavigate,
}: {
  role: Role;
  counts: Partial<Record<CountKey, number>>;
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const groups = navGroupsFor(role);
  const allHrefs = groups.flatMap((g) => g.items.map((i) => i.href));
  // What the user opened or closed by hand, kept only while they stay on the page: the sidebar outlives navigation.
  const [toggled, setToggled] = useState<{ path: string; folds: Partial<Record<FoldKey, boolean>> }>({ path: pathname, folds: {} });
  const folds = toggled.path === pathname ? toggled.folds : {};

  function renderItem(item: NavItem) {
    const active = isActive(pathname, item.href, allHrefs);
    const count = item.count ? (counts[item.count] ?? 0) : 0;
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <QueryLink
          scope="page"
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(ROW, active ? "bg-muted font-semibold text-foreground" : IDLE)}
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{t(item.key)}</span>
          {count > 0 ? (
            <>
              <CountBadge count={count} aria-hidden />
              <span className="sr-only">{t("countWaiting", { count })}</span>
            </>
          ) : null}
        </QueryLink>
      </li>
    );
  }

  return (
    <nav aria-label={t("mainNav")} className="grid gap-6">
      {groups.map((group) => (
        <div key={group.key} className="grid gap-0.5">
          <p className="px-3 py-1 text-meta font-medium text-muted-foreground">{t(group.key)}</p>
          {navSections(group.items).map(({ fold, items }) => {
            if (!fold) {
              return (
                <ul key={items[0].href} className="grid gap-0.5">
                  {items.map(renderItem)}
                </ul>
              );
            }
            const open = folds[fold] ?? activeFold(group.items, pathname) === fold;
            return (
              <div key={fold} className="grid gap-0.5">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setToggled({ path: pathname, folds: { ...folds, [fold]: !open } })}
                  className={cn(ROW, IDLE, "w-full justify-between text-left")}
                >
                  {t(fold)}
                  <ChevronRight className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
                </button>
                {open ? <ul className="grid gap-0.5 pl-2">{items.map(renderItem)}</ul> : null}
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
