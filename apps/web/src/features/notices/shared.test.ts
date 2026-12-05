import { describe, expect, it } from "vitest";
import { addDays, noticeLength, showUntilRange, toStaffNotice } from "./shared";

const row = {
  id: "n1",
  branch_id: null,
  branch_name: null,
  body: "รับชุดเทควันโดที่สั่งไว้ได้ที่เคาน์เตอร์",
  show_until: "2026-12-25",
  created_at: "2026-12-05T08:20:20+00:00",
  created_by_name: "ผู้ดูแล ทดสอบ",
  taken_down_at: null,
  taken_down_by_name: null,
  status: "live",
  can_take_down: false,
};

describe("addDays", () => {
  it.each([
    ["2026-12-05", 0, "2026-12-05"],
    ["2026-12-05", 90, "2027-03-05"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2028-02-28", 1, "2028-02-29"],
  ])("%s + %i = %s", (from, days, to) => {
    expect(addDays(from, days)).toBe(to);
  });
});

describe("showUntilRange", () => {
  it("runs from today to 90 days ahead", () => {
    expect(showUntilRange("2026-12-05")).toEqual({ min: "2026-12-05", max: "2027-03-05" });
  });
});

describe("noticeLength", () => {
  it("counts what is saved: no spaces at either end", () => {
    expect(noticeLength("  ปิดยิม  ")).toBe(6);
    expect(noticeLength("   ")).toBe(0);
  });

  it("counts Thai marks as characters, like char_length", () => {
    expect(noticeLength("ที่จอดรถ")).toBe("ที่จอดรถ".length);
  });
});

describe("toStaffNotice", () => {
  it("maps the RPC row", () => {
    expect(toStaffNotice(row)).toEqual({
      id: "n1",
      branchId: null,
      branchName: null,
      body: "รับชุดเทควันโดที่สั่งไว้ได้ที่เคาน์เตอร์",
      showUntil: "2026-12-25",
      createdAt: "2026-12-05T08:20:20+00:00",
      createdByName: "ผู้ดูแล ทดสอบ",
      takenDownAt: null,
      takenDownByName: null,
      status: "live",
      canTakeDown: false,
    });
  });

  it("reads an unknown status as ended", () => {
    expect(toStaffNotice({ ...row, status: "other" }).status).toBe("ended");
  });
});
