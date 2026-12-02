import { describe, expect, it } from "vitest";
import {
  bangkokHhmm,
  bangkokTimeOfDay,
  displayName,
  keypadAppend,
  keypadComplete,
  keypadDelete,
  needsReload,
  pickCurrentSession,
  PROBLEM,
  resultKind,
  seeTeacherReason,
} from "./kiosk";

const rejected = (problem: string) => ({ ok: true as const, data: { status: "rejected" as const, problem } });

describe("resultKind", () => {
  it("maps ok to the success screen", () => {
    expect(resultKind({ ok: true, data: { status: "ok", student: "ภูมิ", remaining: 1 } })).toBe("ok");
  });

  it("maps each record_checkin problem to its screen", () => {
    expect(resultKind(rejected(PROBLEM.unknownCode))).toBe("unreadable");
    expect(resultKind(rejected(PROBLEM.alreadyCheckedIn))).toBe("already");
    for (const p of [PROBLEM.notBooked, PROBLEM.otherBranch, PROBLEM.expired, PROBLEM.noSessionsLeft, PROBLEM.noSessionToday]) {
      expect(resultKind(rejected(p))).toBe("seeTeacher");
    }
    expect(resultKind(rejected("something new"))).toBe("seeTeacher");
  });

  it("treats a repeated client uuid as already checked in and a queued scan as see-teacher", () => {
    expect(resultKind({ ok: true, data: { status: "duplicate" } })).toBe("already");
    expect(resultKind({ ok: true, data: { status: "queued" } })).toBe("seeTeacher");
  });

  it("shows can't-connect for UNKNOWN and see-teacher for rule errors", () => {
    expect(resultKind({ ok: false, code: "UNKNOWN" })).toBe("offline");
    expect(resultKind({ ok: false, code: "FORBIDDEN" })).toBe("seeTeacher");
  });

  it("reloads the page only when the class is not today's", () => {
    expect(needsReload(rejected(PROBLEM.noSessionToday))).toBe(true);
    expect(needsReload(rejected(PROBLEM.notBooked))).toBe(false);
    expect(needsReload({ ok: false, code: "UNKNOWN" })).toBe(false);
  });
});

describe("seeTeacherReason", () => {
  it("names the four problems a child can be told about", () => {
    expect(seeTeacherReason(rejected(PROBLEM.notBooked))).toBe("notBooked");
    expect(seeTeacherReason(rejected(PROBLEM.otherBranch))).toBe("otherBranch");
    expect(seeTeacherReason(rejected(PROBLEM.expired))).toBe("expired");
    expect(seeTeacherReason(rejected(PROBLEM.noSessionsLeft))).toBe("noSessionsLeft");
  });

  it("has no reason for anything else", () => {
    expect(seeTeacherReason(rejected(PROBLEM.noSessionToday))).toBeNull();
    expect(seeTeacherReason(rejected("something new"))).toBeNull();
    expect(seeTeacherReason({ ok: false, code: "FORBIDDEN" })).toBeNull();
  });
});

describe("displayName", () => {
  it("prefers the nickname, then the full name", () => {
    expect(displayName({ student: "ภูมิ", student_name: "ด.ช.ภูมิ ทดสอบ" })).toBe("ภูมิ");
    expect(displayName({ student: " ", student_name: "ด.ช.ฟ้า ทดสอบ" })).toBe("ด.ช.ฟ้า ทดสอบ");
    expect(displayName({ student: null, student_name: null })).toBeNull();
    expect(displayName(undefined)).toBeNull();
  });
});

describe("pickCurrentSession", () => {
  const s = [
    { id: "a", startsAt: "15:30:00", endsAt: "16:30:00" },
    { id: "b", startsAt: "17:00:00", endsAt: "18:00:00" },
  ];

  it("picks the first class that has not ended", () => {
    expect(pickCurrentSession(s, "09:00:00")?.id).toBe("a");
    expect(pickCurrentSession(s, "16:10:00")?.id).toBe("a");
    expect(pickCurrentSession(s, "16:45:00")?.id).toBe("b");
    expect(pickCurrentSession(s, "17:59:59")?.id).toBe("b");
  });

  it("keeps the last class after all have ended, and null without classes", () => {
    expect(pickCurrentSession(s, "19:00:00")?.id).toBe("b");
    expect(pickCurrentSession([], "10:00:00")).toBeNull();
  });
});

describe("Bangkok time", () => {
  it("formats times in Asia/Bangkok", () => {
    expect(bangkokHhmm("2026-11-24T10:02:00Z")).toBe("17:02");
    expect(bangkokTimeOfDay(new Date("2026-11-24T17:05:09Z"))).toBe("00:05:09");
  });
});

describe("keypad", () => {
  it("adds the S of a printed code before the first digit and removes it with the last digit", () => {
    let code = "";
    for (const d of ["0", "0", "0", "1", "2"]) code = keypadAppend(code, d);
    expect(code).toBe("S00012");
    expect(keypadDelete("S1")).toBe("");
    expect(keypadDelete("S12")).toBe("S1");
    expect(keypadDelete("")).toBe("");
  });

  it("fills in the zeros of a tapped code", () => {
    expect(keypadComplete("S1")).toBe("S00001");
    expect(keypadComplete("S0012")).toBe("S00012");
    expect(keypadComplete("S00012")).toBe("S00012");
    expect(keypadComplete("S123456")).toBe("S123456");
    expect(keypadComplete("OLD-101")).toBe("OLD-101");
    expect(keypadComplete("")).toBe("");
  });

  it("does not touch a code typed by a scanner", () => {
    expect(keypadAppend("IMP-00", "1")).toBe("IMP-001");
  });
});
