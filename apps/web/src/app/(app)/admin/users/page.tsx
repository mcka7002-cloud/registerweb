import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryForm } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserList } from "@/features/admin/components/user-list";
import { UserRoleChips } from "@/features/admin/components/user-role-chips";
import { listBranchOptions, listUsers } from "@/features/admin/queries";
import { filterUsers, roleFilter } from "@/features/admin/user-filter";
import { requireRole } from "@/lib/auth";

/** ผู้ใช้: roles and branches per account, filtered by search and role. */
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string }> }) {
  const me = await requireRole("admin");
  const sp = await searchParams;
  const q = sp.q ?? "";
  const role = roleFilter(sp.role);
  const [t, tc, users, branches] = await Promise.all([
    getTranslations("admin.users"),
    getTranslations(),
    listUsers(),
    listBranchOptions(),
  ]);
  const { shown, counts } = filterUsers(users, q, role);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <QueryForm key={`${q}:${role}`} action="/admin/users" className="flex w-full max-w-xl gap-3 lg:w-96" role="search">
          {role ? <input type="hidden" name="role" value={role} /> : null}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-subtle-foreground" aria-hidden />
            <Input name="q" defaultValue={q} placeholder={t("search")} aria-label={t("search")} className="pl-11" />
          </div>
          <Button type="submit" variant="outline" size="lg">
            {tc("actions.search")}
          </Button>
        </QueryForm>
        <UserRoleChips q={q} role={role} counts={counts} />
      </div>
      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        {shown.length === 0 ? <EmptyState title={t("empty")} /> : <UserList users={shown} branches={branches} meId={me.id} />}
      </PendingArea>
    </>
  );
}
