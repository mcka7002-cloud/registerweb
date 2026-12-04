import { describe, expect, it } from "vitest";
import { careFor, type CareSource } from "./care";

const student: CareSource = {
  medical_notes: "หอบหืด พกยาพ่นในกระเป๋าสีแดง",
  health_consent_at: "2026-12-04T03:00:00Z",
  emergency_name: "คุณยาย ทดสอบ",
  emergency_phone: "0890000000",
  guardians: [
    { full_name: "คุณพ่อ ทดสอบ", phones: ["0822222222"], sort_order: 2 },
    { full_name: "คุณแม่ ทดสอบ", phones: ["0811111111", "0811111112"], sort_order: 1 },
  ],
};

describe("careFor", () => {
  it.each([null, "", "   "])("gives nothing without a note (%j)", (medical_notes) => {
    expect(careFor({ ...student, medical_notes })).toBeNull();
  });

  it("gives nothing for a note without the health consent", () => {
    expect(careFor({ ...student, health_consent_at: null })).toBeNull();
  });

  it("gives the note with the first guardian and their first phone", () => {
    expect(careFor(student)).toEqual({ note: "หอบหืด พกยาพ่นในกระเป๋าสีแดง", contact: "คุณแม่ ทดสอบ", phone: "0811111111" });
  });

  it("uses the emergency contact when there is no guardian, as for adults", () => {
    expect(careFor({ ...student, guardians: [] })).toMatchObject({ contact: "คุณยาย ทดสอบ", phone: "0890000000" });
  });

  it("still gives the note when there is nobody to call", () => {
    expect(careFor({ ...student, guardians: [], emergency_name: null, emergency_phone: null })).toEqual({
      note: "หอบหืด พกยาพ่นในกระเป๋าสีแดง",
      contact: null,
      phone: null,
    });
  });
});
