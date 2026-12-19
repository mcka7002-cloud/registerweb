import { describe, expect, it } from "vitest";
import { blockOf, canRepeat, repeatWeekly, unrepeatWeekly, type PickContext, type Slot } from "./pick";

const slot = (id: string, class_date: string, from: string, to: string): Slot => ({
  id,
  class_date,
  starts_at: `${from}:00`,
  ends_at: `${to}:00`,
  class_type: "basic",
});
// Mondays 4, 11, 18 January 2027 and the Wednesday after the first
const all = [
  slot("m1", "2027-01-04", "17:00", "18:00"),
  slot("m1late", "2027-01-04", "18:00", "19:00"),
  slot("m1clash", "2027-01-04", "17:30", "18:30"),
  slot("w1", "2027-01-06", "17:00", "18:00"),
  slot("m2", "2027-01-11", "17:00", "18:00"),
  slot("m3", "2027-01-18", "17:00", "18:00"),
];
const ctx = (over: Partial<PickContext<Slot>> = {}): PickContext<Slot> => ({
  all,
  picked: [],
  booked: [],
  left: null,
  weeklyLimit: null,
  ...over,
});
const byId = (id: string) => all.find((s) => s.id === id)!;

describe("blockOf", () => {
  it("blocks an overlapping time, allows back to back", () => {
    const c = ctx({ picked: ["m1"] });
    expect(blockOf(byId("m1clash"), c)).toBe("clash");
    expect(blockOf(byId("m1late"), c)).toBeNull();
    expect(blockOf(byId("m1"), c)).toBeNull();
  });
  it("blocks a time that overlaps a booking, or that the database marked", () => {
    const booked = [{ class_session_id: "x", class_date: "2027-01-04", starts_at: "17:00:00", ends_at: "18:00:00", counts: true }];
    expect(blockOf(byId("m1clash"), ctx({ booked }))).toBe("clash");
    expect(blockOf({ ...byId("w1"), clash: true }, ctx())).toBe("clash");
  });
  it("says booked for a class already booked", () => {
    const booked = [{ class_session_id: "m1", class_date: "2027-01-04", starts_at: "17:00:00", ends_at: "18:00:00", counts: true }];
    expect(blockOf(byId("m1"), ctx({ booked }))).toBe("booked");
  });
  it("blocks a third class in a week of limit 2, but not the next week", () => {
    const c = ctx({ picked: ["m1", "m1late"], weeklyLimit: 2 });
    expect(blockOf(byId("w1"), c)).toBe("week_full");
    expect(blockOf(byId("m2"), c)).toBeNull();
  });
  it("blocks when nothing is left", () => {
    expect(blockOf(byId("m2"), ctx({ picked: ["m1"], left: 1 }))).toBe("none_left");
  });
});

describe("repeatWeekly", () => {
  it("repeats the same weekday and time to the end of the list", () => {
    expect(repeatWeekly("m1", ctx({ picked: ["m1"] }))).toEqual({ picked: ["m1", "m2", "m3"], skipped: 0 });
  });
  it("stops at what is left and reports skipped", () => {
    expect(repeatWeekly("m1", ctx({ picked: ["m1"], left: 2 }))).toEqual({ picked: ["m1", "m2"], skipped: 1 });
  });
  it("keeps other picks", () => {
    expect(repeatWeekly("m2", ctx({ picked: ["w1", "m2"] }))).toEqual({ picked: ["w1", "m2", "m3"], skipped: 0 });
  });
});

describe("unrepeatWeekly", () => {
  it("removes only that series after the chosen class", () => {
    expect(unrepeatWeekly("m1", all, ["m1", "w1", "m2", "m3"])).toEqual(["m1", "w1"]);
  });
});

describe("canRepeat", () => {
  const booked = (id: string, class_date: string) => ({ class_session_id: id, class_date, starts_at: "17:00:00", ends_at: "18:00:00", counts: true });
  it("is false when every later week is already booked, or there is none", () => {
    expect(canRepeat("m1", ctx({ booked: [booked("m2", "2027-01-11"), booked("m3", "2027-01-18")] }))).toBe(false);
    expect(canRepeat("w1", ctx())).toBe(false);
  });
  it("is true while a later week can still be picked or is picked", () => {
    expect(canRepeat("m1", ctx({ booked: [booked("m2", "2027-01-11")] }))).toBe(true);
    expect(canRepeat("m1", ctx({ picked: ["m1", "m2", "m3"] }))).toBe(true);
  });
});

describe("package window", () => {
  const window = { expires_on: null, duration_days: 8, must_start_by: "2027-01-31" };
  it("blocks classes after the expiry day", () => {
    const c = ctx({ window: { ...window, expires_on: "2027-01-11" } });
    expect(blockOf(byId("m2"), c)).toBeNull();
    expect(blockOf(byId("m3"), c)).toBe("out_of_window");
  });
  it("counts the duration from the first picked class when not started", () => {
    const c = ctx({ picked: ["m1"], window });
    expect(blockOf(byId("m2"), c)).toBeNull();
    expect(blockOf(byId("m3"), c)).toBe("out_of_window");
    expect(repeatWeekly("m1", c)).toEqual({ picked: ["m1", "m2"], skipped: 1 });
  });
  it("counts the duration from a class the package already holds", () => {
    const held = { class_session_id: "x", class_date: "2027-01-04", starts_at: "09:00:00", ends_at: "10:00:00", counts: true };
    expect(blockOf(byId("m3"), ctx({ booked: [held], window }))).toBe("out_of_window");
  });
  it("blocks a start after the last day to start", () => {
    expect(blockOf(byId("m3"), ctx({ window: { ...window, must_start_by: "2027-01-10" } }))).toBe("out_of_window");
  });
});
