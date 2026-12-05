import { describe, expect, it } from "vitest";
import {
  bkkParts,
  bkkTimestamp,
  callee,
  contactFor,
  editSteps,
  injuryFieldErrors,
  type InjuryFields,
  type InjuryInput,
  type Translate,
} from "./format";

describe("bkkTimestamp / bkkParts", () => {
  it("builds a Bangkok timestamp from a date and a time", () => {
    expect(bkkTimestamp("2026-12-16", "17:25")).toBe("2026-12-16T17:25:00+07:00");
    expect(new Date(bkkTimestamp("2026-12-16", "17:25")).toISOString()).toBe("2026-12-16T10:25:00.000Z");
  });
  it("is empty without a time or a date", () => {
    expect(bkkTimestamp("2026-12-16", "")).toBe("");
    expect(bkkTimestamp("", "17:25")).toBe("");
  });
  it("reads the Bangkok date and time back, also across midnight UTC", () => {
    expect(bkkParts("2026-12-16T10:25:00.000Z")).toEqual({ date: "2026-12-16", time: "17:25" });
    expect(bkkParts("2026-12-16T18:05:00+00:00")).toEqual({ date: "2026-12-17", time: "01:05" });
    expect(bkkParts(new Date(bkkTimestamp("2026-12-04", "00:00")))).toEqual({ date: "2026-12-04", time: "00:00" });
  });
});

describe("injuryFieldErrors", () => {
  const base: InjuryInput = {
    occurredDate: "2026-12-16",
    occurredTime: "17:25",
    whatHappened: "ล้มตอนฝึกเตะ",
    careGiven: "ประคบเย็น",
    helpers: "",
    informedDate: "2026-12-16",
    informedTime: "17:40",
  };
  const now = new Date("2026-12-16T12:00:00Z"); // 19:00 in Bangkok

  it("marks each empty required field", () => {
    expect(injuryFieldErrors("FIELDS_REQUIRED", { ...base, occurredTime: "", careGiven: "  " }, now)).toEqual({
      occurred: "required",
      care_given: "required",
    });
  });
  it("marks the fields that are too long", () => {
    const long = "ก".repeat(1001);
    expect(injuryFieldErrors("TOO_LONG", { ...base, whatHappened: long, helpers: "ข".repeat(201) }, now)).toEqual({
      what_happened: "tooLong",
      helpers: "tooLong",
    });
    expect(injuryFieldErrors("TOO_LONG", { ...base, careGiven: "ค".repeat(1000) }, now)).toEqual({});
  });
  it("puts a call before the injury on the call time", () => {
    expect(injuryFieldErrors("BAD_TIME", { ...base, informedTime: "17:00" }, now)).toEqual({ informed: "before" });
  });
  it("puts a call in the future on the call time", () => {
    expect(injuryFieldErrors("BAD_TIME", { ...base, informedTime: "20:00" }, now)).toEqual({ informed: "future" });
  });
  it("puts an injury time in the future or too old on the injury time", () => {
    expect(injuryFieldErrors("BAD_TIME", { ...base, occurredTime: "19:30", informedTime: "17:40" }, now)).toEqual({ occurred: "bad" });
    expect(injuryFieldErrors("BAD_TIME", { ...base, occurredDate: "2026-12-01", informedTime: "" }, now)).toEqual({ occurred: "bad" });
  });
  it("has no field for other codes", () => {
    expect(injuryFieldErrors("NOT_IN_CLASS", base, now)).toEqual({});
  });
});

describe("editSteps", () => {
  const current: InjuryFields = {
    occurred_at: "2026-12-16T10:25:00+00:00",
    what_happened: "ข้อเท้าซ้ายพลิก",
    care_given: "ประคบเย็น 15 นาที",
    helpers: "ครูเอ, ครูบี",
    parent_informed_at: "2026-12-16T10:40:00+00:00",
  };
  const first = { ...current, what_happened: "ล้ม", helpers: null, parent_informed_at: null };
  const second = { ...current, what_happened: "ข้อเท้าพลิก", occurred_at: "2026-12-16T17:25:00+07:00" };

  it("lists what each edit changed, newest first", () => {
    const steps = editSteps(current, [
      { edited_at: "2026-12-16T11:05:00Z", edited_by_name: "ครูเอ", before: first },
      { edited_at: "2026-12-16T12:00:00Z", edited_by_name: "ผู้จัดการ", before: second },
    ]);
    expect(steps.map((s) => s.edited_by_name)).toEqual(["ผู้จัดการ", "ครูเอ"]);
    // the newest edit changed only the text; the same moment written another way is not a change
    expect(steps[0].changes).toEqual([{ field: "what_happened", before: "ข้อเท้าพลิก", after: "ข้อเท้าซ้ายพลิก" }]);
    expect(steps[1].changes.map((c) => c.field)).toEqual(["what_happened", "helpers", "parent_informed_at"]);
    expect(steps[1].changes[2]).toEqual({ field: "parent_informed_at", before: null, after: "2026-12-16T10:40:00+00:00" });
  });
  it("is empty without edits", () => {
    expect(editSteps(current, [])).toEqual([]);
  });
});

describe("contactFor / callee", () => {
  const t: Translate = (key, values) =>
    key === "kin" ? "พ่อ แม่ ปู่ ย่า ตา ยาย" : key === "titled" ? `คุณ${values?.relation}` : key === "emergency" ? "ผู้ติดต่อฉุกเฉิน" : key;

  it("takes the first guardian and their main number", () => {
    const c = contactFor({
      emergency_name: null,
      emergency_phone: null,
      guardians: [
        { relation: "พ่อ", phones: ["0823456789"], sort_order: 2 },
        { relation: "แม่", phones: ["0812345678", "0897654321"], sort_order: 1 },
      ],
    });
    expect(c).toEqual({ kind: "guardian", relation: "แม่", phone: "0812345678" });
    expect(callee(t, c)).toBe("คุณแม่");
  });
  it("keeps a relation that is not a family word as typed", () => {
    expect(callee(t, { kind: "guardian", relation: "ผู้ปกครอง", phone: null })).toBe("ผู้ปกครอง");
    expect(callee(t, { kind: "guardian", relation: "คุณแม่", phone: null })).toBe("คุณแม่");
  });
  it("uses the emergency contact of an adult without a guardian", () => {
    const c = contactFor({ emergency_name: "สมศรี ใจดี", emergency_phone: "0811111111", guardians: [] });
    expect(c).toEqual({ kind: "emergency", name: "สมศรี ใจดี", phone: "0811111111" });
    expect(callee(t, c)).toBe("สมศรี ใจดี");
    expect(callee(t, { kind: "emergency", name: null, phone: "0811111111" })).toBe("ผู้ติดต่อฉุกเฉิน");
  });
  it("is null with nobody to call", () => {
    expect(contactFor({ emergency_name: null, emergency_phone: null, guardians: [] })).toBeNull();
    expect(callee(t, null)).toBe("ผู้ติดต่อฉุกเฉิน");
  });
});
