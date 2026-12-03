import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { VoidReviewActions } from "@/features/control/components/void-review-actions";
import { formatThaiDateTime } from "@/features/control/format";
import { listVoidRequests } from "@/features/control/queries";
import { requireRole } from "@/lib/auth";
import { cn, formatBaht } from "@/lib/utils";

/** คิวตรวจ: receipts waiting for another ผู้ดูแลระบบ than the one who asked to approve or reject (same look as D5 tables). */
export default async function QueuePage() {
  const me = await requireRole("admin");
  const [t, tAudit, rows] = await Promise.all([
    getTranslations("control.queue"),
    getTranslations("control.audit"),
    listVoidRequests(),
  ]);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {t("title")}
            {rows.length > 0 ? (
              <StatusPill tone="warn" className="font-sans">
                {t("count", { count: rows.length })}
              </StatusPill>
            ) : null}
          </span>
        }
        description={t("description")}
      />
      {rows.length === 0 ? (
        <EmptyState title={t("empty")} description={t("emptyHint")} />
      ) : (
        <DataTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={TH}>{t("docNo")}</TableHead>
              <TableHead className={cn(TH, "text-right")}>{t("total")}</TableHead>
              <TableHead className={TH}>{t("branch")}</TableHead>
              <TableHead className={TH}>{t("customer")}</TableHead>
              <TableHead className={TH}>{t("requestedBy")}</TableHead>
              <TableHead className={TH}>{t("reason")}</TableHead>
              <TableHead className={TH}>
                <span className="sr-only">{t("approve")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className="align-top">
                <TableCell className={TD}>
                  <Link
                    href={`/receipts/${r.id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                    aria-label={`${t("open")} ${r.doc_no}`}
                  >
                    {r.doc_no}
                  </Link>
                </TableCell>
                <TableCell className={cn(TD, "text-right font-medium tabular-nums")}>
                  {tAudit("values.baht", { amount: formatBaht(r.total) })}
                </TableCell>
                <TableCell className={cn(TD, "text-muted-foreground")}>{r.branch ?? tAudit("noBranch")}</TableCell>
                <TableCell className={TD}>{r.customer_name}</TableCell>
                <TableCell className={TD}>
                  <div>{r.requested_by ?? tAudit("unknownUser")}</div>
                  <div className="text-meta text-muted-foreground">{formatThaiDateTime(r.requested_at)}</div>
                </TableCell>
                <TableCell className={cn(TD, "min-w-48 whitespace-normal")}>{r.reason}</TableCell>
                <TableCell className={TD}>
                  <VoidReviewActions documentId={r.id} docNo={r.doc_no} ownRequest={r.requested_by_id === me.id} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </DataTable>
      )}
    </>
  );
}
