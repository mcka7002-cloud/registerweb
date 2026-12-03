import { describe, expect, it } from "vitest";
import { missingOnReceipt, taxBranchCodeProblem, taxIdMissing, taxIdProblem } from "./tax-id";

describe("taxBranchCodeProblem", () => {
  it.each([
    ["1", "invalid"],
    ["0000a", "invalid"],
    ["000001", "invalid"],
    ["", null],
    [" ", null],
    [null, null],
    ["00000", null],
    ["00001", null],
    [" 00001 ", null],
  ])("%j → %s", (value, problem) => {
    expect(taxBranchCodeProblem(value)).toBe(problem);
  });
});

describe("missingOnReceipt", () => {
  const full = { vat_enabled: true, tax_id: "0105500000001", legal_name: "บริษัท ตัวอย่าง จำกัด", tax_branch_code: "00000" };

  it("is empty when everything is filled in", () => {
    expect(missingOnReceipt(full)).toEqual([]);
  });
  it("names what is missing, in the order of the form", () => {
    expect(missingOnReceipt({ ...full, legal_name: " " })).toEqual(["legal_name"]);
    expect(missingOnReceipt({ ...full, legal_name: null, tax_id: "0-0000-00000-00-0", tax_branch_code: null })).toEqual([
      "legal_name",
      "tax_id",
      "tax_branch_code",
    ]);
  });
  it("asks only for the tax id when the branch charges no VAT", () => {
    expect(missingOnReceipt({ vat_enabled: false, tax_id: null, legal_name: null, tax_branch_code: null })).toEqual(["tax_id"]);
    expect(missingOnReceipt({ ...full, vat_enabled: false, legal_name: null })).toEqual([]);
  });
});

describe("taxIdProblem", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["0105500000001", null],
    ["0-1055-00000-00-1", null],
    ["0 1055 00000 00 1", null],
    ["010550000000", "invalid"],
    ["01055000000012", "invalid"],
    ["0105A00000001", "invalid"],
    ["0-0000-00000-00-0", "sample"],
    ["0000000000000", "sample"],
  ])("%j → %s", (value, problem) => {
    expect(taxIdProblem(value)).toBe(problem);
  });
});

describe("taxIdMissing", () => {
  it("is true for empty, malformed and sample ids", () => {
    expect(taxIdMissing(null)).toBe(true);
    expect(taxIdMissing("")).toBe(true);
    expect(taxIdMissing("123")).toBe(true);
    expect(taxIdMissing("0-0000-00000-00-0")).toBe(true);
    expect(taxIdMissing("0105500000001")).toBe(false);
  });
});
