import { describe, expect, it } from "vitest";
import { earliestTransferDate, transferDateProblem } from "./transfer-date";

describe("transferDateProblem", () => {
  it("takes today and the 30 days before it from a parent", () => {
    expect(transferDateProblem("2026-12-04", "2026-12-04")).toBeNull();
    expect(transferDateProblem("2026-12-05", "2026-12-04")).toBe("future");
    expect(transferDateProblem("2026-11-04", "2026-12-04")).toBeNull(); // 30 days
    expect(transferDateProblem("2026-11-03", "2026-12-04")).toBe("tooOld");
  });

  it("counts from the day the slip was sent when staff correct the date", () => {
    expect(transferDateProblem("2026-10-20", "2026-12-04", "2026-11-01")).toBeNull();
    expect(transferDateProblem("2026-11-01", "2026-12-04", "2026-11-01")).toBeNull();
    expect(transferDateProblem("2026-11-02", "2026-12-04", "2026-11-01")).toBe("future");
    expect(transferDateProblem("2026-10-02", "2026-12-04", "2026-11-01")).toBeNull(); // 30 days
    expect(transferDateProblem("2026-10-01", "2026-12-04", "2026-11-01")).toBe("tooOld");
  });

  it("refuses text that is not a calendar day", () => {
    for (const value of ["04/12/2569", "", "2026-12", "2026-11-31", "2026-13-01", "2026-12-04T00:00:00Z"]) {
      expect(transferDateProblem(value, "2026-12-04"), value).toBe("invalid");
    }
  });

  it("counts days across a year end and a leap day", () => {
    expect(transferDateProblem("2026-12-31", "2027-01-30")).toBeNull();
    expect(transferDateProblem("2026-12-30", "2027-01-30")).toBe("tooOld");
    expect(transferDateProblem("2028-02-29", "2028-03-30")).toBeNull();
  });
});

describe("earliestTransferDate", () => {
  it("is 30 days before: the `min` of the date field", () => {
    expect(earliestTransferDate("2026-12-04")).toBe("2026-11-04");
    expect(earliestTransferDate("2027-01-30")).toBe("2026-12-31");
  });
});
