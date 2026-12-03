import { describe, expect, it } from "vitest";
import { taxIdMissing, taxIdProblem } from "./tax-id";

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
