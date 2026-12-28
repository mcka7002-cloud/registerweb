import { describe, expect, it } from "vitest";
import common from "../../../messages/th/common.json";
import type { Translate } from "@/lib/class-label";
import { bookingMode, canBookByDay, firstDayOptions, firstFull, regularLine, sharedTime, stillUsable } from "./regular";

/** The root translator over common.json, enough for the weekday and time texts. */
const t: Translate = (key, values) => {
  const raw = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], common);
  return String(raw).replace(/\{(\w+)\}/g, (_, k: string) => String(values?.[k] ?? ""));
};

describe("bookingMode", () => {
  it("matches SQL _package_mode", () => {
    expect(bookingMode({ sessions_total: 8, weekly_limit: 2, class_types: ["basic"] })).toBe("weekly");
    expect(bookingMode({ sessions_total: null, weekly_limit: null, class_types: ["basic", "athletes"] })).toBe("single");
    expect(bookingMode({ sessions_total: null, weekly_limit: 5, class_types: ["athletes"] })).toBe("single");
    expect(bookingMode({ sessions_total: 5, weekly_limit: null, class_types: ["run"] })).toBe("single");
    expect(bookingMode({ sessions_total: 5, weekly_limit: 1, class_types: ["run"] })).toBe("single");
    expect(bookingMode({ sessions_total: 8, weekly_limit: null, class_types: ["basic"] })).toBe("staff");
  });
});

describe("stillUsable", () => {
  it("follows the PACKAGE_EXPIRED rule", () => {
    const today = "2026-12-05";
    expect(stillUsable({ starts_on: null, expires_on: null, must_start_by: "2026-12-05" }, today)).toBe(true);
    expect(stillUsable({ starts_on: null, expires_on: null, must_start_by: "2026-12-04" }, today)).toBe(false);
    expect(stillUsable({ starts_on: "2026-11-01", expires_on: "2026-12-05", must_start_by: "2026-11-01" }, today)).toBe(true);
    expect(stillUsable({ starts_on: "2026-11-01", expires_on: "2026-12-04", must_start_by: "2026-11-01" }, today)).toBe(false);
  });
});

describe("canBookByDay", () => {
  const today = "2026-12-05";
  const open = { starts_on: null, expires_on: null, must_start_by: "2027-01-04" };
  const weekly = { mode: "weekly" as const, waiting: false, sessionsLeft: 8, booked: 0, ...open };

  it("offers a weekly package while it has sessions not booked yet (answer 174)", () => {
    expect(canBookByDay(weekly, today)).toBe(true);
    expect(canBookByDay({ ...weekly, booked: 7 }, today)).toBe(true);
    expect(canBookByDay({ ...weekly, booked: 8 }, today)).toBe(false);
  });

  it("hides a weekly package that waits for an older one or can no longer be used", () => {
    expect(canBookByDay({ ...weekly, waiting: true }, today)).toBe(false);
    expect(canBookByDay({ ...weekly, must_start_by: "2026-12-04" }, today)).toBe(false);
  });

  it("keeps one-at-a-time packages as before and leaves staff-only ones to the teacher", () => {
    expect(canBookByDay({ ...weekly, mode: "single", sessionsLeft: null }, today)).toBe(true);
    expect(canBookByDay({ ...weekly, mode: "single", sessionsLeft: 0, waiting: true }, today)).toBe(true);
    expect(canBookByDay({ ...weekly, mode: "staff" }, today)).toBe(false);
  });
});

describe("regularLine", () => {
  it("names the days Monday first with one time", () => {
    expect(
      regularLine(t, [
        { weekday: 3, starts_at: "17:00:00", ends_at: "18:00:00" },
        { weekday: 1, starts_at: "17:00:00", ends_at: "18:00:00" },
      ]),
    ).toBe("ทุกวันจันทร์และพุธ 17:00–18:00 น.");
  });
  it("puts Sunday last", () => {
    expect(
      regularLine(t, [
        { weekday: 0, starts_at: "06:30:00", ends_at: "07:30:00" },
        { weekday: 5, starts_at: "06:30:00", ends_at: "07:30:00" },
      ]),
    ).toBe("ทุกวันศุกร์และอาทิตย์ 06:30–07:30 น.");
  });
  it("gives each day its own time when they differ", () => {
    expect(
      regularLine(t, [
        { weekday: 6, starts_at: "10:00:00", ends_at: "11:00:00" },
        { weekday: 1, starts_at: "17:00:00", ends_at: "18:00:00" },
      ]),
    ).toBe("ทุกวันจันทร์และเสาร์ · จันทร์ 17:00–18:00 น. · เสาร์ 10:00–11:00 น.");
  });
  it("names a day once when it has two classes", () => {
    expect(
      regularLine(t, [
        { weekday: 6, starts_at: "13:00:00", ends_at: "14:00:00" },
        { weekday: 6, starts_at: "10:00:00", ends_at: "11:00:00" },
      ]),
    ).toBe("ทุกวันเสาร์ · เสาร์ 10:00–11:00 น. · เสาร์ 13:00–14:00 น.");
  });
  it("is empty without days", () => {
    expect(regularLine(t, [])).toBe("");
  });
  it("takes the separator of D3e", () => {
    expect(regularLine(t, [{ weekday: 1, starts_at: "17:00:00", ends_at: "18:00:00" }], " · ")).toBe("ทุกวันจันทร์ · 17:00–18:00 น.");
  });
});

describe("sharedTime", () => {
  it("is the one time, or null when the days differ", () => {
    const mon = { weekday: 1, starts_at: "17:00:00", ends_at: "18:00:00" };
    expect(sharedTime(t, [mon, { ...mon, weekday: 3 }])).toBe("17:00–18:00 น.");
    expect(sharedTime(t, [mon, { weekday: 6, starts_at: "10:00:00", ends_at: "11:00:00" }])).toBeNull();
    expect(sharedTime(t, [])).toBeNull();
  });
});

describe("firstDayOptions", () => {
  it("lists the chosen weekdays in the window without holidays", () => {
    // 5 Dec 2026 is a Saturday; Mondays 7, 14, 21, 28 and Wednesdays 9, 16, 23, 30
    expect(firstDayOptions("2026-12-05", "2026-12-16", [1, 3])).toEqual(["2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16"]);
    expect(firstDayOptions("2026-12-05", "2026-12-16", [1, 3], ["2026-12-07"])).toEqual(["2026-12-09", "2026-12-14", "2026-12-16"]);
  });
  it("includes both ends and is empty without weekdays", () => {
    expect(firstDayOptions("2026-12-07", "2026-12-14", [1])).toEqual(["2026-12-07", "2026-12-14"]);
    expect(firstDayOptions("2026-12-07", "2026-12-14", [])).toEqual([]);
  });
});

describe("firstFull", () => {
  it("finds the first class at or over capacity", () => {
    const dates = [
      { date: "2026-12-23", booked_count: 12, capacity: 30 },
      { date: "2026-12-25", booked_count: 30, capacity: 30 },
      { date: "2026-12-30", booked_count: 31, capacity: 30 },
    ];
    expect(firstFull(dates)?.date).toBe("2026-12-25");
    expect(firstFull([{ date: "2026-12-25", booked_count: 99, capacity: null }])).toBeNull();
  });
});
