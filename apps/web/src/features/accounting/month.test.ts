import { describe, expect, it } from "vitest";
import { formatThaiMonth, isMonth, recentMonths, salesHref } from "./month";

describe("recentMonths", () => {
  it("starts with this month and goes back over the year end", () => {
    expect(recentMonths("2026-01-15", 3)).toEqual(["2026-01", "2025-12", "2025-11"]);
  });

  it("skips no short month on the 31st", () => {
    expect(recentMonths("2026-12-31", 12)).toEqual([
      "2026-12", "2026-11", "2026-10", "2026-09", "2026-08", "2026-07",
      "2026-06", "2026-05", "2026-04", "2026-03", "2026-02", "2026-01",
    ]);
  });
});

describe("isMonth", () => {
  it("takes YYYY-MM only, and no Buddhist year", () => {
    expect(isMonth("2026-11")).toBe(true);
    for (const bad of [null, undefined, "", "2026", "2026-13", "2026-00", "2026-1", "2026-11-01", "2569-11", "0000-01", "2026-11\n", ["2026-11"]]) {
      expect(isMonth(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("formatThaiMonth", () => {
  it("writes the month in full with the Buddhist year", () => {
    expect(formatThaiMonth("2026-11")).toBe("พฤศจิกายน 2569");
    expect(formatThaiMonth("2027-01")).toBe("มกราคม 2570");
  });
});

describe("salesHref", () => {
  it("leaves the branch out for all branches", () => {
    expect(salesHref("/admin/sales", "2026-11", null)).toBe("/admin/sales?month=2026-11");
    expect(salesHref("/admin/sales/export", "2026-11", "b1")).toBe("/admin/sales/export?month=2026-11&branch=b1");
  });
});
