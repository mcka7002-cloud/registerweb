import Link from "next/link";
import { useTranslations } from "next-intl";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn, formatBaht } from "@/lib/utils";
import type { TodayPayment } from "../queries";

const TH = "h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground";
const time = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

/** Today's payments on D1 "รับเงินวันนี้"; with `cancelled` the D1g list, where the method gives way to the status. */
export function TakingsTable({
  payments,
  cancelled = false,
  footer,
}: {
  payments: TodayPayment[];
  cancelled?: boolean;
  footer?: React.ReactNode;
}) {
  const t = useTranslations("cashier");
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <Table className="text-label">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={TH}>{t("today.time")}</TableHead>
            <TableHead className={TH}>{t("today.docNo")}</TableHead>
            <TableHead className={TH}>{t("today.student")}</TableHead>
            <TableHead className={TH}>{cancelled ? t("today.status") : t("today.method")}</TableHead>
            <TableHead className={cn(TH, "text-right")}>{t("today.amount")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="px-5 py-3.5 text-muted-foreground tabular-nums">{time.format(new Date(p.paid_at))}</TableCell>
              <TableCell className="px-5 py-3.5">
                {p.documentId ? (
                  <Link href={`/receipts/${p.documentId}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                    {p.docNo}
                  </Link>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="px-5 py-3.5 whitespace-normal">{p.students.join(", ") || "—"}</TableCell>
              <TableCell className="px-5 py-3.5 text-muted-foreground">
                {cancelled ? <StatusPill tone="danger">{t("today.cancelled")}</StatusPill> : t(`methods.${p.method}`)}
              </TableCell>
              <TableCell className="px-5 py-3.5 text-right font-medium tabular-nums">{formatBaht(p.amount)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        {footer}
      </Table>
    </div>
  );
}
