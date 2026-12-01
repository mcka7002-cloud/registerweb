import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { listBranches } from "@/features/admin/queries";
import { taxIdMissing } from "@/features/admin/tax-id";
import { requireRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

/** Branch list; each row opens the D7 page with the branch's receipt details. */
export default async function BranchesPage() {
  await requireRole("admin");
  const [t, branches] = await Promise.all([getTranslations("admin.branches"), listBranches()]);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild size="lg">
            <Link href="/admin/branches/new">{t("add")}</Link>
          </Button>
        }
      />
      {branches.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <DataTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={cn(TH, "w-[112px]")}>{t("code")}</TableHead>
              <TableHead className={TH}>{t("name")}</TableHead>
              <TableHead className={cn(TH, "w-[200px]")}>{t("taxId")}</TableHead>
              <TableHead className={cn(TH, "w-[150px]")}>{t("vat")}</TableHead>
              <TableHead className={cn(TH, "w-[80px]")}>
                <span className="sr-only">{t("edit")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {branches.map((b) => (
              <TableRow key={b.id}>
                <TableCell className={cn(TD, "font-medium")}>{b.code}</TableCell>
                <TableCell className={cn(TD, "whitespace-normal")}>
                  <div className="font-medium">{b.name}</div>
                  {b.address ? <div className="text-meta text-muted-foreground">{b.address}</div> : null}
                </TableCell>
                <TableCell className={TD}>
                  {taxIdMissing(b.tax_id) ? (
                    <StatusPill tone="danger">{b.tax_id?.trim() ? b.tax_id : t("taxIdMissing")}</StatusPill>
                  ) : (
                    <span className="tabular-nums">{b.tax_id}</span>
                  )}
                </TableCell>
                <TableCell className={TD}>
                  {b.vat_enabled ? (
                    <StatusPill tone="ok">
                      {b.vat_inclusive
                        ? t("vatInclusiveShort", { rate: b.vat_rate })
                        : t("vatExclusiveShort", { rate: b.vat_rate })}
                    </StatusPill>
                  ) : (
                    <StatusPill tone="neutral">{t("vatOff")}</StatusPill>
                  )}
                </TableCell>
                <TableCell className={TD}>
                  <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
                    <Link href={`/admin/branches/${b.id}`}>{t("edit")}</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </DataTable>
      )}
    </>
  );
}
