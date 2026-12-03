import type { Database } from "@/lib/database.types";
import { reportError } from "@/lib/report-error";
import { createClient } from "@/lib/supabase/server";

type Nullable = "seller_name" | "seller_branch_code" | "seller_tax_id" | "items" | "method" | "voided_on" | "void_reason";
type Returned = Database["public"]["Functions"]["sales_month"]["Returns"][number];

/** One receipt from `sales_month`. The generated types leave out which columns can be null. */
export type SalesRow = Omit<Returned, Nullable> & { [K in Nullable]: Returned[K] | null };

/** Below the API's limit of 1,000 rows a call, which would cut a long month short without an error. */
const PAGE = 500;

/**
 * Receipts paid in `month` ("2026-11") plus older ones cancelled in it, by branch and number; null = all branches.
 * `log` writes the download to the history, once. Throws when the read fails, because an empty list means "no sales"
 * to whoever files the tax.
 */
export async function listSales(month: string, branchId: string | null, log: boolean): Promise<SalesRow[]> {
  const supabase = await createClient();
  const rows: SalesRow[] = [];
  for (;;) {
    const { data, error } = await supabase
      .rpc("sales_month", { p_month: `${month}-01`, p_branch: branchId as string, p_log: log && rows.length === 0 })
      .order("branch_code")
      .order("doc_no")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) {
      console.error("[listSales]", error);
      await reportError("rpc:sales_month", error.code || "UNKNOWN");
      throw new Error("sales_month failed");
    }
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
