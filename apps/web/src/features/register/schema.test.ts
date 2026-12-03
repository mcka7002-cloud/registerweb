import { describe, expect, it } from "vitest";
import { registrationSchema } from "./schema";

const form = {
  branch_id: "b0000000-0000-0000-0000-000000000001",
  first_name: "ด.ช.ต้นน้ำ",
  last_name: "ทดสอบ",
  first_name_en: "Tonnam",
  last_name_en: "Thodsob",
  nickname: "",
  birth_date: "2018-05-01",
  gender: "",
  height_cm: "",
  medical_notes: "",
  guardian_name: "คุณแม่ ทดสอบ",
  relation: "แม่",
  phone1: "081-234-5678",
  phone2: "",
  phone3: "",
  pdpa_consent: "on",
};
const wrongFields = (input: Record<string, unknown>) => {
  const r = registrationSchema.safeParse(input);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => i.path[0]))].sort();
};

describe("registrationSchema: health consent (B-120)", () => {
  it("refuses a health note without the health consent, on that field", () => {
    expect(wrongFields({ ...form, medical_notes: "หอบหืด" })).toEqual(["health_consent"]);
  });

  it("accepts a health note with the health consent", () => {
    const r = registrationSchema.parse({ ...form, medical_notes: " หอบหืด ", health_consent: "on" });
    expect(r).toMatchObject({ medical_notes: "หอบหืด", health_consent: "on" });
  });

  it.each(["", "   ", "\n\t "])("accepts an empty note (%j) without the consent and stores nothing", (medical_notes) => {
    const r = registrationSchema.parse({ ...form, medical_notes });
    expect(r.medical_notes).toBeNull();
    expect(r.health_consent).toBeUndefined();
  });

  it("reports the missing consent together with the other wrong fields, so the parent fixes them in one go", () => {
    expect(wrongFields({ ...form, last_name: "", medical_notes: "หอบหืด" })).toEqual(["health_consent", "last_name"]);
  });
});
