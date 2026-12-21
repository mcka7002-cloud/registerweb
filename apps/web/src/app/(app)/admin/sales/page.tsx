import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SalesFilters } from "@/features/accounting/components/sales-filters";
import { salesTotals } from "@/features/accounting/csv";
import { formatThaiMonth, isMonth, recentMonths, salesHref } from "@/features/accounting/month";
import { listSales } from "@/features/accounting/queries";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { listBranchOptions } from "@/features/admin/queries";
import { ErrorBox } from "@/features/portal/components/screen-parts";
import { requireRole } from "@/lib/auth";
import { cn, formatBaht, formatThaiDate, todayInBangkok } from "@/lib/utils";

/** Two years in the picker; `?month=` opens any older month. */
const MONTHS = 24;

/** D8 · ยอดขายรายเดือน: receipts by the day the money was sent, totals, and the file for the accountant. */
export default async function SalesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const [sp, t, tMethod, branches] = await Promise.all([
    searchParams,
    getTranslations("accounting"),
    getTranslations("cashier.methods"),
    listBranchOptions(),
  ]);
  const recent = recentMonths(todayInBangkok(), MONTHS);
  const month = isMonth(sp.month) ? sp.month : recent[0];
  const branchId = branches.find((b) => b.id === sp.branch)?.id ?? null;
  const months = recent.includes(month) ? recent : [...recent, month].sort().reverse();

  const rows = await listSales(month, branchId, false).catch(() => null);
  const totals = salesTotals(rows ?? []);
  const stats = [
    { label: t("totals.count"), value: t("totals.receipts", { count: totals.count }) },
    { label: t("columns.net"), value: formatBaht(totals.net) },
    { label: t("columns.vat"), value: formatBaht(totals.vat) },
    { label: t("totals.totalBaht"), value: formatBaht(totals.total) },
    { label: t("totals.cancelled"), value: t("totals.receipts", { count: totals.cancelled }) },
  ];

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          // A plain link: next/link would fetch the file ahead of the click, and every read of it goes into the history.
          <Button asChild size="lg" className="max-sm:w-full">
            <a href={salesHref("/admin/sales/export", month, branchId)}>{t("download")}</a>
          </Button>
        }
      />
      <SalesFilters
        month={month}
        months={months.map((value) => ({ value, label: formatThaiMonth(value) }))}
        branchId={branchId}
        branches={branches}
      />

      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        {rows === null ? (
          <ErrorBox title={t("loadFailed")} body={t("loadFailedHint")} />
        ) : (
          <>
            <dl aria-label={t("totals.label")} className="mb-6 grid grid-cols-2 gap-x-4 gap-y-5 rounded-2xl border bg-card p-5 sm:px-8 sm:py-6 lg:grid-cols-5 lg:px-12">
              {stats.map((s) => (
                <div key={s.label} className="grid min-w-0">
                  <dt className="text-meta text-muted-foreground">{s.label}</dt>
                  <dd className="font-heading text-xl font-medium tabular-nums xl:text-2xl">{s.value}</dd>
                </div>
              ))}
            </dl>

            {rows.length === 0 ? (
              <EmptyState title={t("empty")} description={t("emptyHint")} />
            ) : (
              <DataTable>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className={TH}>{t("columns.paidOn")}</TableHead>
                    <TableHead className={TH}>{t("columns.docNo")}</TableHead>
                    <TableHead className={TH}>{t("columns.customer")}</TableHead>
                    <TableHead className={TH}>{t("columns.items")}</TableHead>
                    <TableHead className={TH}>{t("columns.method")}</TableHead>
                    <TableHead className={cn(TH, "text-right")}>{t("totals.totalBaht")}</TableHead>
                    <TableHead className={TH}>{t("columns.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.document_id}>
                      <TableCell className={cn(TD, "tabular-nums")}>{formatThaiDate(r.paid_on)}</TableCell>
                      <TableCell className={TD}>
                        <Link
                          href={`/receipts/${r.document_id}`}
                          className="font-semibold text-primary tabular-nums underline-offset-4 hover:underline"
                        >
                          {r.doc_no}
                        </Link>
                      </TableCell>
                      <TableCell className={cn(TD, "min-w-32 whitespace-normal")}>{r.customer_name}</TableCell>
                      <TableCell className={cn(TD, "min-w-40 whitespace-normal")}>{r.items}</TableCell>
                      <TableCell className={TD}>{r.method ? tMethod(r.method) : "—"}</TableCell>
                      <TableCell className={cn(TD, "text-right font-medium tabular-nums")}>{formatBaht(r.total)}</TableCell>
                      <TableCell className={TD}>
                        <StatusPill tone={r.status === "void" ? "danger" : "ok"}>{t(`statuses.${r.status}`)}</StatusPill>
                        {r.sold_in_other_month ? <p className="mt-1 text-help text-muted-foreground">{t("soldInOtherMonth")}</p> : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </DataTable>
            )}
          </>
        )}
      </PendingArea>
    </>
  );
}
