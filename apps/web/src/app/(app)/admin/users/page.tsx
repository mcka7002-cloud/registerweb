import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryForm } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { UserAccessDialog } from "@/features/admin/components/user-access-dialog";
import { listBranchOptions, listUsers } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

/** ผู้ใช้: roles and branches per account (the D5 look; not drawn in Figma). */
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole("admin");
  const { q = "" } = await searchParams;
  const [t, tc, users, branches] = await Promise.all([
    getTranslations("admin.users"),
    getTranslations(),
    listUsers(),
    listBranchOptions(),
  ]);
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? users.filter((u) => u.full_name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle))
    : users;
  const codeOf = (id: string) => branches.find((b) => b.id === id)?.code ?? "?";

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <QueryForm key={q} action="/admin/users" className="mb-6 flex max-w-xl gap-3" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-subtle-foreground" aria-hidden />
          <Input name="q" defaultValue={q} placeholder={t("search")} aria-label={t("search")} className="pl-11" />
        </div>
        <Button type="submit" variant="outline" size="lg">
          {tc("actions.search")}
        </Button>
      </QueryForm>
      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        {shown.length === 0 ? (
          <EmptyState title={t("empty")} />
        ) : (
          <DataTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={TH}>{t("name")}</TableHead>
                <TableHead className={cn(TH, "w-[180px]")}>{t("role")}</TableHead>
                <TableHead className={cn(TH, "w-[200px]")}>{t("branches")}</TableHead>
                <TableHead className={cn(TH, "w-[140px]")}>
                  <span className="sr-only">{t("edit")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className={cn(TD, "whitespace-normal")}>
                    <div className="font-medium">{u.full_name}</div>
                    <div className="text-meta text-muted-foreground">{u.email}</div>
                  </TableCell>
                  <TableCell className={TD}>
                    <StatusPill tone={u.role === "admin" ? "gold" : u.role === "customer" ? "neutral" : "ok"}>
                      {tc(`roles.${u.role}`)}
                    </StatusPill>
                  </TableCell>
                  <TableCell className={cn(TD, "text-muted-foreground")}>
                    {u.role === "admin"
                      ? t("allBranchesShort")
                      : u.branch_ids.length === 0
                        ? t("noBranches")
                        : u.branch_ids.map(codeOf).join(", ")}
                  </TableCell>
                  <TableCell className={cn(TD, "text-right")}>
                    <UserAccessDialog user={u} branches={branches} isSelf={u.id === me.id} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        )}
      </PendingArea>
    </>
  );
}
