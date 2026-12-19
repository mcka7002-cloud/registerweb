import { describe, expect, it } from "vitest";
import { addMonths, clampDate, inRange, isIsoDate, minuteOptions, monthGrid, yearOptions } from "./date-time";

describe("monthGrid", () => {
  it("starts on Sunday and knows leap years", () => {
    const feb = monthGrid(2028, 2);
    expect(feb.blank).toBe(2);
    expect(feb.days).toHaveLength(29);
    expect(feb.days.at(-1)).toBe("2028-02-29");
  });
});

describe("dates", () => {
  it("rejects impossible dates", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });
  it("keeps a date inside min and max", () => {
    expect(inRange("2026-12-19", "2026-12-19", "2026-12-20")).toBe(true);
    expect(inRange("2026-12-18", "2026-12-19")).toBe(false);
    expect(clampDate("2026-01-01", "2026-02-01")).toBe("2026-02-01");
    expect(clampDate("2026-03-01", undefined, "2026-02-01")).toBe("2026-02-01");
  });
  it("steps months across years", () => {
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
  });
  it("offers years from the range, and the shown year even outside it", () => {
    expect(yearOptions("2026-12-19", 2026, "2026-11-19", "2027-01-01")).toEqual([2027, 2026]);
    const open = yearOptions("2026-12-19", 2026);
    expect([open[0], open.at(-1)]).toEqual([2036, 1926]);
    expect(yearOptions("2026-12-19", 1900).at(-1)).toBe(1900);
  });
});

describe("minuteOptions", () => {
  it("steps by 5", () => expect(minuteOptions()).toEqual(["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]));
  it("keeps a value off the step in its place", () => expect(minuteOptions("43").slice(8, 11)).toEqual(["40", "43", "45"]));
});
