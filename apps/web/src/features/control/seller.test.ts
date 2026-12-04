import { describe, expect, it } from "vitest";
import { sellerLines } from "./seller";

const doc = {
  seller_name: "บริษัท ตัวอย่าง จำกัด",
  seller_branch: "สาขาหลัก",
  seller_branch_code: "00000",
  seller_address: "กรุงเทพมหานคร",
  seller_tax_id: "0999999999999",
};

describe("sellerLines", () => {
  it("reads the stored seller of the receipt", () => {
    expect(sellerLines(doc)).toEqual({
      name: "บริษัท ตัวอย่าง จำกัด",
      branch: "สาขาหลัก",
      branchKind: "head",
      branchCode: "00000",
      address: "กรุงเทพมหานคร",
      taxId: "0999999999999",
    });
  });

  it("tells the head office from a branch by the Revenue Department code", () => {
    expect(sellerLines({ ...doc, seller_branch_code: "00000" }).branchKind).toBe("head");
    expect(sellerLines({ ...doc, seller_branch_code: "00001" })).toMatchObject({ branchKind: "branch", branchCode: "00001" });
    expect(sellerLines({ ...doc, seller_branch_code: null })).toMatchObject({ branchKind: null, branchCode: null });
  });

  it("gives null for everything a receipt from before this round does not have, so no empty line is printed", () => {
    expect(
      sellerLines({ seller_name: null, seller_branch: "สาขาหลัก", seller_branch_code: null, seller_address: "  ", seller_tax_id: "" }),
    ).toEqual({ name: null, branch: "สาขาหลัก", branchKind: null, branchCode: null, address: null, taxId: null });
  });
});
