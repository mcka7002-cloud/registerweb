import { describe, expect, it } from "vitest";
import { dayMark, defaultDay, monthGrid, monthRange, parseMonth, shiftMonth, weekdayOf } from "./calendar";

describe("parseMonth", () => {
  it("takes a well-formed month", () => {
    expect(parseMonth("2027-01", "2026-12-05")).toBe("2027-01");
  });
  it("falls back to the month of today", () => {
    expect(parseMonth(undefined, "2026-12-05")).toBe("2026-12");
    expect(parseMonth("2026-13", "2026-12-05")).toBe("2026-12");
    expect(parseMonth("2026-1", "2026-12-05")).toBe("2026-12");
    expect(parseMonth("x", "2026-12-05")).toBe("2026-12");
  });
});

describe("shiftMonth", () => {
  it("crosses the year both ways", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-05", 0)).toBe("2026-05");
    expect(shiftMonth("2026-05", -17)).toBe("2024-12");
  });
});

describe("monthRange", () => {
  it("knows the last day, leap years included", () => {
    expect(monthRange("2026-12")).toEqual({ first: "2026-12-01", last: "2026-12-31" });
    expect(monthRange("2028-02").last).toBe("2028-02-29");
    expect(monthRange("2027-02").last).toBe("2027-02-28");
  });
});

describe("weekdayOf", () => {
  it("counts Sunday as 0", () => {
    expect(weekdayOf("2026-12-06")).toBe(0); // Sunday
    expect(weekdayOf("2026-12-07")).toBe(1); // Monday
    expect(weekdayOf("2026-12-05")).toBe(6); // Saturday
    expect(weekdayOf("1969-12-31")).toBe(3); // before the epoch
  });
});

describe("monthGrid", () => {
  it("draws December 2569 as in Figma M2d: 29 and 30 Nov first, 1 and 2 Jan last", () => {
    const weeks = monthGrid("2026-12");
    expect(weeks).toHaveLength(5);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0].map((d) => d.day)).toEqual([29, 30, 1, 2, 3, 4, 5]);
    expect(weeks[0][0]).toEqual({ date: "2026-11-29", day: 29, inMonth: false });
    expect(weeks[0][2]).toEqual({ date: "2026-12-01", day: 1, inMonth: true });
    expect(weeks[4].map((d) => d.day)).toEqual([27, 28, 29, 30, 31, 1, 2]);
    expect(weeks[4][6].inMonth).toBe(false);
  });
  it("starts on the 1st when it is a Sunday and can take six weeks", () => {
    const nov = monthGrid("2026-11"); // 1 Nov 2026 is a Sunday
    expect(nov[0][0]).toEqual({ date: "2026-11-01", day: 1, inMonth: true });
    expect(monthGrid("2027-05")).toHaveLength(6); // 1 May 2027 is a Saturday, 31 days
    expect(monthGrid("2026-02")).toHaveLength(4); // 1 Feb 2026 is a Sunday, 28 days
  });
});

describe("dayMark", () => {
  it("shows a class still to come before an absence before attended", () => {
    expect(dayMark(["attended", "booked"])).toBe("booked");
    expect(dayMark(["attended", "absent"])).toBe("absent");
    expect(dayMark(["attended"])).toBe("attended");
    expect(dayMark([])).toBeNull();
  });
});

describe("defaultDay", () => {
  const days = ["2026-12-07", "2026-12-09", "2026-12-21", "2027-01-04"];
  it("opens the next class of this month from today", () => {
    expect(defaultDay("2026-12", "2026-12-17", days)).toBe("2026-12-21");
    expect(defaultDay("2026-12", "2026-12-09", days)).toBe("2026-12-09");
  });
  it("opens today when no class is left this month", () => {
    expect(defaultDay("2026-12", "2026-12-25", days)).toBe("2026-12-25");
  });
  it("opens the first class of another month, or nothing", () => {
    expect(defaultDay("2027-01", "2026-12-17", days)).toBe("2027-01-04");
    expect(defaultDay("2027-02", "2026-12-17", days)).toBeNull();
  });
});
