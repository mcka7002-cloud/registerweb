import { PendingArea, QueryLink } from "@/components/pending-nav";
import { getTranslations } from "next-intl/server";
import { PageSkeleton } from "@/components/page-skeleton";
import { BottomTabs } from "@/components/app-shell/bottom-tabs";
import { MobileMenu } from "@/components/app-shell/mobile-menu";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { UserCard } from "@/components/app-shell/user-card";
import { BrandLogo } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { loadStaffShell } from "@/features/shell/queries";
import { homePathFor, requireRole, type Me } from "@/lib/auth";
import { cn } from "@/lib/utils";

/** Phone app bar (Figma M2 / T1): logo, name over role, then actions. White, 1 px line under it. */
async function AppBar({
  me,
  subtitle,
  actions,
  className,
  narrow = false,
}: {
  me: Me;
  subtitle: string;
  actions: React.ReactNode;
  className?: string;
  narrow?: boolean;
}) {
  const t = await getTranslations("app");
  return (
    <header data-app-chrome="mobile" className={cn("sticky top-0 z-40 border-b bg-card print:hidden", className)}>
      <div className={cn("mx-auto flex items-center gap-3 py-2.5 pr-3 pl-5", narrow && "max-w-xl")}>
        <QueryLink scope="page" href={homePathFor(me.role)} className="shrink-0 rounded-md" aria-label={t("home")}>
          <BrandLogo alt={t("logoAlt")} priority className="h-[33px]" />
        </QueryLink>
        <div className="min-w-0 flex-1 text-right text-meta leading-normal">
          <p className="truncate font-medium">{me.fullName}</p>
          <p className="truncate text-muted-foreground">{subtitle}</p>
        </div>
        {actions}
      </div>
    </header>
  );
}

/** Parent shell: phone layout at every width (app bar, centred column, tab bar). */
async function CustomerShell({ me, children }: { me: Me; children: React.ReactNode }) {
  const t = await getTranslations();
  return (
    <div className="flex min-h-dvh flex-col">
      <AppBar me={me} subtitle={t(`roles.${me.role}`)} actions={<SignOutButton variant="icon" />} narrow />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 py-4">
        <PendingArea scope="page" fallback={<PageSkeleton kind="cards" />}>{children}</PendingArea>
      </main>
      <BottomTabs role={me.role} />
    </div>
  );
}

/**
 * Staff shell. Desktop (≥ lg): the 264 px sidebar from Figma D1/D5. Phone and tablet: app bar with a menu sheet,
 * plus the three-tab bar for teachers (T1).
 */
async function StaffShell({ me, children }: { me: Me; children: React.ReactNode }) {
  const t = await getTranslations();
  const { counts, branchNames } = await loadStaffShell(me);
  const role = t(`roles.${me.role}`);
  const subtitle = me.role !== "admin" && branchNames.length > 0 ? `${role} · ${branchNames.join(", ")}` : role;

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-66 shrink-0 flex-col gap-7 overflow-y-auto border-r bg-card px-4 py-6 lg:flex print:hidden">
        <QueryLink scope="page" href={homePathFor(me.role)} className="w-fit rounded-md px-3" aria-label={t("app.home")}>
          <BrandLogo alt={t("app.logoAlt")} priority className="h-[43px]" />
        </QueryLink>
        <SidebarNav role={me.role} counts={counts} />
        <div className="mt-auto">
          <UserCard name={me.fullName} subtitle={subtitle} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AppBar
          me={me}
          subtitle={subtitle}
          className="lg:hidden"
          actions={
            <>
              <MobileMenu role={me.role} counts={counts} footer={<UserCard name={me.fullName} subtitle={subtitle} />} />
              <SignOutButton variant="icon" />
            </>
          }
        />
        <main className="flex w-full flex-1 flex-col px-5 py-4 lg:px-10 lg:py-8">
          <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">
            <PendingArea scope="page" fallback={<PageSkeleton kind="table" />}>{children}</PendingArea>
          </div>
        </main>
        <BottomTabs role={me.role} />
      </div>
    </div>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole();
  if (me.role === "customer") return <CustomerShell me={me}>{children}</CustomerShell>;
  return <StaffShell me={me}>{children}</StaffShell>;
}
