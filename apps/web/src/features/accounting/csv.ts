import type { PaymentMethod } from "@/features/payments/queries";
import { sumBaht } from "@/features/payments/takings";
import type { SalesRow } from "./queries";

export type SalesColumn =
  | "paidOn" | "issuedOn" | "docNo" | "branch" | "branchCode" | "seller" | "taxId" | "customer" | "items"
  | "method" | "net" | "vat" | "total" | "status" | "voidedOn" | "voidReason" | "note";

/** Thai texts of the file: `columns`, `statuses` and the note are in messages/th/accounting.json. */
export interface SalesCsvLabels {
  columns: Record<SalesColumn, string>;
  methods: Record<PaymentMethod, string>;
  statuses: Record<SalesRow["status"], string>;
  soldInOtherMonth: string;
}

const money = (amount: number) => amount.toFixed(2);

/** Columns of the accountant's file, in the order of docs/mvp2.2/contracts.md "Monthly sales file". */
const COLUMNS: [SalesColumn, (r: SalesRow, l: SalesCsvLabels) => string | null][] = [
  ["paidOn", (r) => r.paid_on],
  ["issuedOn", (r) => r.issued_on],
  ["docNo", (r) => r.doc_no],
  ["branch", (r) => r.branch_name],
  ["branchCode", (r) => r.seller_branch_code],
  ["seller", (r) => r.seller_name],
  ["taxId", (r) => r.seller_tax_id],
  ["customer", (r) => r.customer_name],
  ["items", (r) => r.items],
  ["method", (r, l) => r.method && l.methods[r.method]],
  ["net", (r) => money(r.subtotal)],
  ["vat", (r) => money(r.vat_amount)],
  ["total", (r) => money(r.total)],
  ["status", (r, l) => l.statuses[r.status]],
  ["voidedOn", (r) => r.voided_on],
  ["voidReason", (r) => r.void_reason],
  ["note", (r, l) => (r.sold_in_other_month ? l.soldInOtherMonth : null)],
];

/** One cell: a leading `'` stops a spreadsheet from running it as a formula; quotes keep commas and line breaks inside. */
function cell(value: string | null): string {
  const text = /^[=+\-@]/.test(value ?? "") ? `'${value}` : (value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The monthly file: UTF-8 with BOM (or Excel garbles Thai), CRLF after every line, one receipt per row, no totals. */
export function salesCsv(rows: SalesRow[], labels: SalesCsvLabels): string {
  const lines = [COLUMNS.map(([key]) => labels.columns[key]), ...rows.map((r) => COLUMNS.map(([, value]) => value(r, labels)))];
  return `\uFEFF${lines.map((line) => `${line.map(cell).join(",")}\r\n`).join("")}`;
}

/** Totals of a month: receipts sold in it that still stand. `cancelled` counts every cancelled receipt in the list. */
export function salesTotals(rows: SalesRow[]): { count: number; net: number; vat: number; total: number; cancelled: number } {
  const standing = rows.filter((r) => r.status !== "void" && !r.sold_in_other_month);
  return {
    count: standing.length,
    net: sumBaht(standing.map((r) => r.subtotal)),
    vat: sumBaht(standing.map((r) => r.vat_amount)),
    total: sumBaht(standing.map((r) => r.total)),
    cancelled: rows.filter((r) => r.status === "void").length,
  };
}

/** `sales-BKK-2026-11.csv`, `sales-all-2026-11.csv`. Admins type branch codes, so other characters become `_`. */
export function salesFileName(branchCode: string | null, month: string): string {
  return `sales-${branchCode === null ? "all" : branchCode.replace(/[^A-Za-z0-9-]+/g, "_")}-${month}.csv`;
}
