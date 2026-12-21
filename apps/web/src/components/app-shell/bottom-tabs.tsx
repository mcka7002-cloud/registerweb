"use client";

import { QueryLink } from "@/components/pending-nav";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Role } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { isActive, tabsFor, type TabItem } from "./nav-config";

function TabIcon({ icon }: { icon: TabItem["icon"] }) {
  if (icon === "home") {
    // Figma glyph (public/icons/home.svg) drawn through a mask so it takes the tab's text colour.
    return (
      <span
        aria-hidden
        className="block size-[22px] bg-current"
        style={{ mask: "url(/icons/home.svg) center / contain no-repeat", WebkitMask: "url(/icons/home.svg) center / contain no-repeat" }}
      />
    );
  }
  const Icon = icon;
  return <Icon className="size-[22px]" aria-hidden />;
}

/**
 * Phone tab bar. Parent (M2): active tab = sunken pill + ink SemiBold. Teacher (T1): active = primary-soft pill
 * across the tab + primary SemiBold. Hidden on focus pages (see globals.css).
 */
export function BottomTabs({ role }: { role: Role }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const tabs = tabsFor(role);
  if (tabs.length === 0) return null;
  const allHrefs = tabs.map((tab) => tab.href);
  const teacher = role === "teacher";

  return (
    <nav
      aria-label={t("tabsNav")}
      data-app-chrome="mobile"
      className={cn(
        "sticky bottom-0 z-30 border-t bg-card px-2 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] print:hidden",
        teacher && "lg:hidden",
      )}
    >
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((tab) => {
          const active = isActive(pathname, tab.href, allHrefs);
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <QueryLink
                scope="page"
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="flex flex-col items-center gap-1 rounded-md py-1 text-meta focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "flex items-center justify-center rounded-full px-[18px] py-1",
                    teacher && "w-full",
                    active && (teacher ? "bg-primary-soft text-primary" : "bg-muted text-foreground"),
                    !active && "text-muted-foreground",
                  )}
                >
                  <TabIcon icon={tab.icon} />
                </span>
                <span
                  className={cn(
                    "truncate",
                    active ? "font-semibold" : teacher ? "font-normal" : "font-medium",
                    active ? (teacher ? "text-primary" : "text-foreground") : "text-muted-foreground",
                  )}
                >
                  {t(tab.key)}
                </span>
              </QueryLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
