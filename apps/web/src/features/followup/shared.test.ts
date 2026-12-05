import { describe, expect, it } from "vitest";
import { countByTab, followUpTab, phoneText, rowsForTab, toFollowUpRow } from "./shared";

const rpcRow = {
  student_id: "s1",
  name: "ด.ช.ณดล รักเรียน",
  nickname: "ณดล",
  branch_id: "b1",
  branch_name: "สาขาหลัก",
  reason: "not_renewed",
  since: "2026-11-26",
  days: 9,
  last_attended: "2026-11-23",
  contact_name: "ผู้ปกครองของณดล",
  contact_relation: "แม่",
  phone: "0892223344",
  last_call: { result: "no_answer", note: null, at: "2026-12-03T08:20:20+00:00", by_name: "ครูสมชาย ทดสอบ", count: 2 },
};

describe("followUpTab", () => {
  it.each([
    ["absent", "absent"],
    ["not_renewed", "not_renewed"],
    ["all", "all"],
    [undefined, "all"],
    ["quit", "all"],
  ])("reads %j as %s", (raw, tab) => {
    expect(followUpTab(raw)).toBe(tab);
  });
});

describe("countByTab and rowsForTab", () => {
  const rows = [{ reason: "absent" as const }, { reason: "not_renewed" as const }, { reason: "absent" as const }];

  it("counts every row and each reason", () => {
    expect(countByTab(rows)).toEqual({ all: 3, absent: 2, not_renewed: 1 });
  });

  it("keeps the order and narrows by reason", () => {
    expect(rowsForTab(rows, "all")).toBe(rows);
    expect(rowsForTab(rows, "absent")).toEqual([rows[0], rows[2]]);
    expect(rowsForTab(rows, "not_renewed")).toEqual([rows[1]]);
  });
});

describe("phoneText", () => {
  it.each([
    ["0892223344", "089-222-3344"],
    ["021234567", "02-123-4567"],
    ["+66 89 222 3344", "+66 89 222 3344"],
    ["12345", "12345"],
  ])("shows %s as %s", (phone, text) => {
    expect(phoneText(phone)).toBe(text);
  });
});

describe("toFollowUpRow", () => {
  it("maps the RPC row and its last call", () => {
    expect(toFollowUpRow(rpcRow)).toEqual({
      studentId: "s1",
      name: "ด.ช.ณดล รักเรียน",
      nickname: "ณดล",
      branchId: "b1",
      branchName: "สาขาหลัก",
      reason: "not_renewed",
      since: "2026-11-26",
      days: 9,
      lastAttended: "2026-11-23",
      contactName: "ผู้ปกครองของณดล",
      contactRelation: "แม่",
      phone: "0892223344",
      lastCall: { result: "no_answer", note: null, at: "2026-12-03T08:20:20+00:00", byName: "ครูสมชาย ทดสอบ", count: 2 },
    });
  });

  it("gives no call when there is none, and empty texts as null", () => {
    const row = toFollowUpRow({ ...rpcRow, last_call: null, nickname: " ", phone: "", contact_relation: null });
    expect(row).toMatchObject({ lastCall: null, nickname: null, phone: null, contactRelation: null });
  });

  it("trims the note and drops a blank one", () => {
    expect(toFollowUpRow({ ...rpcRow, last_call: { ...rpcRow.last_call, note: "  ป่วย  " } })?.lastCall?.note).toBe("ป่วย");
    expect(toFollowUpRow({ ...rpcRow, last_call: { ...rpcRow.last_call, note: "   " } })?.lastCall?.note).toBeNull();
  });

  it("drops a row with a reason the page does not know", () => {
    expect(toFollowUpRow({ ...rpcRow, reason: "other" })).toBeNull();
  });
});
