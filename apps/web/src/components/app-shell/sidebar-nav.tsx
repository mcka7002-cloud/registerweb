"use client";

import { QueryLink } from "@/components/pending-nav";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CountBadge } from "@/components/ui/status-pill";
import type { Role } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { isActive, navGroupsFor, type CountKey } from "./nav-config";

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

  return (
    <nav aria-label={t("mainNav")} className="grid gap-6">
      {groups.map((group) => (
        <div key={group.key} className="grid gap-0.5">
          <p className="px-3 py-1 text-meta font-medium text-muted-foreground">{t(group.key)}</p>
          <ul className="grid gap-0.5">
            {group.items.map((item) => {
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
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-sm px-3 py-2.5 text-label transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                      active ? "bg-muted font-semibold text-foreground" : "font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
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
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
