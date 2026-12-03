import type { NextRequest } from "next/server";
import { getTranslations } from "next-intl/server";
import { salesCsv, salesFileName, type SalesCsvLabels } from "@/features/accounting/csv";
import { isMonth } from "@/features/accounting/month";
import { listSales } from "@/features/accounting/queries";
import { listBranchOptions } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/**
 * GET /admin/sales/export?month=2026-11[&branch=<id>]: the accountant's file of that month (all branches without
 * `branch`). Every download is in the history as `export_sales`. A failed read never gives a file, because one without
 * rows means "no sales".
 */
export async function GET(request: NextRequest): Promise<Response> {
  await requireRole("admin");
  const [t, tCashier, branches] = await Promise.all([getTranslations("accounting"), getTranslations("cashier"), listBranchOptions()]);

  const month = request.nextUrl.searchParams.get("month");
  const branchId = request.nextUrl.searchParams.get("branch");
  const branch = branches.find((b) => b.id === branchId) ?? null;
  if (!isMonth(month) || (branchId !== null && branch === null)) return text(t("exportBadRequest"), 400);

  const rows = await listSales(month, branch?.id ?? null, true).catch(() => null);
  if (rows === null) return text(t("exportFailed"), 500);

  const labels: SalesCsvLabels = {
    columns: t.raw("columns"),
    methods: tCashier.raw("methods"),
    statuses: t.raw("statuses"),
    soldInOtherMonth: t("soldInOtherMonth"),
  };
  return new Response(salesCsv(rows, labels), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${salesFileName(branch?.code ?? null, month)}"`,
      "cache-control": "no-store",
    },
  });
}
