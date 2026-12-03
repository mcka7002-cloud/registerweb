import { describe, expect, it } from "vitest";
import accounting from "../../../messages/th/accounting.json";
import cashier from "../../../messages/th/cashier.json";
import { salesCsv, salesFileName, salesTotals, type SalesCsvLabels } from "./csv";
import type { SalesRow } from "./queries";

const labels: SalesCsvLabels = {
  columns: accounting.columns,
  methods: cashier.methods,
  statuses: accounting.statuses,
  soldInOtherMonth: accounting.soldInOtherMonth,
};

const row = (over: Partial<SalesRow> = {}): SalesRow => ({
  document_id: "d1",
  doc_no: "RC-BKK-2026-00012",
  paid_on: "2026-11-30",
  issued_on: "2026-12-01",
  branch_code: "BKK",
  branch_name: "สาขาหลัก",
  seller_name: "บริษัท ตัวอย่าง จำกัด",
  seller_branch_code: "00000",
  seller_tax_id: "0105558000001",
  customer_name: "คุณแม่ ทดสอบ",
  items: "8 ครั้ง / 30 วัน + ค่าสมาชิกรายปี",
  method: "cash",
  subtotal: 3271.03,
  vat_amount: 228.97,
  total: 3500,
  status: "issued",
  voided_on: null,
  void_reason: null,
  sold_in_other_month: false,
  ...over,
});

const HEADER =
  "วันที่ชำระ,วันที่ออก,เลขที่,สาขา,รหัสสาขา (สรรพากร),ชื่อผู้ประกอบการ,เลขประจำตัวผู้เสียภาษี,ลูกค้า,รายการ,วิธีชำระ,ยอดก่อน VAT,VAT,รวม,สถานะ,วันที่ยกเลิก,เหตุผลที่ยกเลิก,หมายเหตุ";

describe("salesCsv", () => {
  it("starts with a BOM, ends every line with CRLF and has the contract's columns in order", () => {
    expect(salesCsv([row()], labels)).toBe(
      `\uFEFF${HEADER}\r\n` +
        "2026-11-30,2026-12-01,RC-BKK-2026-00012,สาขาหลัก,00000,บริษัท ตัวอย่าง จำกัด,0105558000001,คุณแม่ ทดสอบ," +
        "8 ครั้ง / 30 วัน + ค่าสมาชิกรายปี,เงินสด,3271.03,228.97,3500.00,ออกแล้ว,,,\r\n",
    );
  });

  it("still has the header without rows", () => {
    expect(salesCsv([], labels)).toBe(`\uFEFF${HEADER}\r\n`);
  });

  it("marks a cancelled receipt, and one sold in another month", () => {
    const csv = salesCsv(
      [
        row({ status: "void", voided_on: "2026-12-02", void_reason: "ออกผิดคน" }),
        row({ status: "void", voided_on: "2026-12-02", void_reason: "ออกผิดคน", sold_in_other_month: true }),
      ],
      labels,
    );
    const lines = csv.split("\r\n");
    expect(lines[1].endsWith(",3500.00,ยกเลิกแล้ว,2026-12-02,ออกผิดคน,")).toBe(true);
    expect(lines[2].endsWith(",3500.00,ยกเลิกแล้ว,2026-12-02,ออกผิดคน,ยกเลิกในเดือนนี้ ขายเดือนก่อน")).toBe(true);
  });

  it("quotes commas, quotes and line breaks, so a value stays one cell", () => {
    expect(salesCsv([row({ customer_name: 'สมชาย, "ชาย"' })], labels)).toContain(',"สมชาย, ""ชาย""",');
    expect(salesCsv([row({ void_reason: "ออกผิดคน\nต้องเป็นน้องอีกคน" })], labels)).toContain(',"ออกผิดคน\nต้องเป็นน้องอีกคน",');
    expect(salesCsv([row({ void_reason: "ก\r\nข" })], labels)).toContain(',"ก\r\nข",');
  });

  it("puts ' before =, +, - and @ so a spreadsheet runs no formula", () => {
    for (const bad of ["=1+1", "+66812345678", "-2", "@SUM(A1)"]) {
      expect(salesCsv([row({ customer_name: bad })], labels)).toContain(`,'${bad},`);
    }
    expect(salesCsv([row({ customer_name: '=HYPERLINK("http://x","y")' })], labels)).toContain(`,"'=HYPERLINK(""http://x"",""y"")",`);
    expect(salesCsv([row({ customer_name: "ก=1" })], labels)).toContain(",ก=1,");
  });

  it("writes money with two decimals and no thousands comma, and leaves empty values empty", () => {
    const csv = salesCsv(
      [row({ subtotal: 1234567.5, vat_amount: 0, total: 1234567.5, method: null, seller_name: null, seller_branch_code: null, seller_tax_id: null, items: null })],
      labels,
    );
    expect(csv.split("\r\n")[1]).toBe("2026-11-30,2026-12-01,RC-BKK-2026-00012,สาขาหลัก,,,,คุณแม่ ทดสอบ,,,1234567.50,0.00,1234567.50,ออกแล้ว,,,");
  });
});

describe("salesTotals", () => {
  it("leaves cancelled receipts and receipts of another month out of the sums, and counts the cancelled", () => {
    expect(
      salesTotals([
        row(),
        row({ subtotal: 1682.24, vat_amount: 117.76, total: 1800 }),
        row({ status: "void" }),
        row({ status: "void", sold_in_other_month: true }),
      ]),
    ).toEqual({ count: 2, net: 4953.27, vat: 346.73, total: 5300, cancelled: 2 });
  });

  it("adds in satang", () => {
    const many = Array.from({ length: 3 }, () => row({ subtotal: 0.1, vat_amount: 0.2, total: 0.3 }));
    expect(salesTotals(many)).toEqual({ count: 3, net: 0.3, vat: 0.6, total: 0.9, cancelled: 0 });
  });

  it("is all zero without rows", () => {
    expect(salesTotals([])).toEqual({ count: 0, net: 0, vat: 0, total: 0, cancelled: 0 });
  });
});

describe("salesFileName", () => {
  it("names the branch code or all, and the month", () => {
    expect(salesFileName("BKK", "2026-11")).toBe("sales-BKK-2026-11.csv");
    expect(salesFileName(null, "2026-11")).toBe("sales-all-2026-11.csv");
  });

  it("keeps characters out that a header or a disk refuses", () => {
    expect(salesFileName('ก"/\r\nA', "2026-11")).toBe("sales-_A-2026-11.csv");
  });
});
