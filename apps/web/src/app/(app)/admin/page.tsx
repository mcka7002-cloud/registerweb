import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Building2, Calendar, ChevronRight, ClipboardList, Package, User } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { requireRole } from "@/lib/auth";

// Same lucide glyphs as the sidebar (components/app-shell/nav-config.ts).
const LINKS = [
  { href: "/admin/branches", key: "branches", icon: Building2 },
  { href: "/admin/schedule", key: "schedule", icon: Calendar },
  { href: "/admin/packages", key: "packages", icon: Package },
  { href: "/admin/users", key: "users", icon: User },
  { href: "/staff", key: "staff", icon: ClipboardList },
] as const;

/** หน้าผู้ดูแลระบบ: shortcuts to the admin pages (the D5 card look; not drawn in Figma). */
export default async function AdminHomePage() {
  await requireRole("admin");
  const t = await getTranslations("admin.hub");

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LINKS.map(({ href, key, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-start gap-4 rounded-2xl border bg-card p-6 transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted group-hover:bg-card">
              <Icon className="size-5 text-muted-foreground" aria-hidden />
            </span>
            <span className="grid flex-1 gap-0.5">
              <span className="text-[1.0625rem] font-semibold">{t(key)}</span>
              <span className="text-meta text-muted-foreground">{t(`${key}Desc`)}</span>
            </span>
            <ChevronRight className="mt-0.5 size-5 shrink-0 text-subtle-foreground" aria-hidden />
          </Link>
        ))}
      </div>
    </>
  );
}
