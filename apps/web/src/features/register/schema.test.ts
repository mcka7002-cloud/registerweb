import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registrationSchema } from "./schema";

const student = {
  branch_id: "b0000000-0000-0000-0000-000000000001",
  first_name: "ด.ช.ต้นน้ำ",
  last_name: "ทดสอบ",
  first_name_en: "Tonnam",
  last_name_en: "Thodsob",
  nickname: "",
  gender: "",
  height_cm: "",
  medical_notes: "",
  pdpa_consent: "on",
};
const noSecond = { guardian2_name: "", guardian2_relation: "", guardian2_phone: "" };
const noGuardian = { guardian_name: "", relation: "", phone1: "", phone2: "", phone3: "", ...noSecond };
const noContact = { phone: "", emergency_name: "", emergency_phone: "" };

/** As the action passes it: every field of both versions, empty text where the form sent none. */
const child = {
  ...student,
  birth_date: "2018-05-01",
  guardian_name: "คุณแม่ ทดสอบ",
  relation: "แม่",
  phone1: "081-234-5678",
  phone2: "",
  phone3: "",
  ...noSecond,
  ...noContact,
};
const adult = {
  ...student,
  birth_date: "1997-03-12",
  ...noGuardian,
  phone: "089 111 2222",
  emergency_name: " คุณเอ ตัวอย่าง ",
  emergency_phone: "02-345-6789",
};

type Input = Record<string, unknown> & { birth_date: string };
const parse = (input: Input) => registrationSchema(input.birth_date).parse(input);
const wrongFields = (input: Input) => {
  const r = registrationSchema(input.birth_date).safeParse(input);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => i.path[0]))].sort();
};

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-05T03:00:00Z") }));
afterEach(() => void vi.useRealTimers());

describe("registrationSchema: health consent (B-120)", () => {
  it("refuses a health note without the health consent, on that field", () => {
    expect(wrongFields({ ...child, medical_notes: "หอบหืด" })).toEqual(["health_consent"]);
    expect(wrongFields({ ...adult, medical_notes: "หอบหืด" })).toEqual(["health_consent"]);
  });

  it("accepts a health note with the health consent", () => {
    const r = parse({ ...child, medical_notes: " หอบหืด ", health_consent: "on" });
    expect(r).toMatchObject({ medical_notes: "หอบหืด", health_consent: "on" });
  });

  it.each(["", "   ", "\n\t "])("accepts an empty note (%j) without the consent and stores nothing", (medical_notes) => {
    const r = parse({ ...child, medical_notes });
    expect(r.medical_notes).toBeNull();
    expect(r.health_consent).toBeUndefined();
  });

  it("reports the missing consent together with the other wrong fields, so the parent fixes them in one go", () => {
    expect(wrongFields({ ...child, last_name: "", medical_notes: "หอบหืด" })).toEqual(["health_consent", "last_name"]);
  });
});

describe("registrationSchema: a child's guardians (#110)", () => {
  const second = { guardian2_name: "คุณพ่อ ทดสอบ", guardian2_relation: "พ่อ", guardian2_phone: "082-345-6789" };

  it("keeps one guardian with up to three numbers, and nothing of an unused second block", () => {
    expect(parse({ ...child, phone2: "0899999999" }).contacts).toEqual({
      guardians: [{ full_name: "คุณแม่ ทดสอบ", relation: "แม่", phones: ["0812345678", "0899999999"] }],
    });
    expect(parse({ ...child, guardian2_name: "  ", guardian2_phone: " - " }).contacts.guardians).toHaveLength(1);
  });

  it("adds the second guardian behind the first", () => {
    expect(parse({ ...child, ...second }).contacts.guardians).toEqual([
      { full_name: "คุณแม่ ทดสอบ", relation: "แม่", phones: ["0812345678"] },
      { full_name: "คุณพ่อ ทดสอบ", relation: "พ่อ", phones: ["0823456789"] },
    ]);
  });

  it.each([
    [{ guardian2_name: "คุณพ่อ" }, ["guardian2_phone", "guardian2_relation"]],
    [{ guardian2_relation: "พ่อ" }, ["guardian2_name", "guardian2_phone"]],
    [{ guardian2_phone: "0823456789" }, ["guardian2_name", "guardian2_relation"]],
    [{ ...second, guardian2_phone: "12" }, ["guardian2_phone"]],
  ])("marks what is missing in a half-filled second block: %j", (filled, fields) => {
    expect(wrongFields({ ...child, ...filled })).toEqual(fields);
  });

  it("marks the half-filled second block together with every other problem", () => {
    expect(wrongFields({ ...child, first_name: "", phone1: "", guardian2_name: "คุณพ่อ", pdpa_consent: undefined })).toEqual([
      "first_name",
      "guardian2_phone",
      "guardian2_relation",
      "pdpa_consent",
      "phone1",
    ]);
  });

  it("needs the first guardian, also when a second one and the child's own number are filled in", () => {
    expect(wrongFields({ ...child, ...noGuardian, ...second, phone: "0891112222" })).toEqual(["guardian_name", "phone1", "relation"]);
  });
});

describe("registrationSchema: 20 years and older (#110)", () => {
  it("takes the own number and the emergency contact instead of a guardian", () => {
    expect(parse(adult).contacts).toEqual({
      guardians: [],
      phone: "0891112222",
      emergency_name: "คุณเอ ตัวอย่าง",
      emergency_phone: "023456789",
    });
  });

  it("marks all three contact fields when they are empty, and nothing of the guardian block", () => {
    expect(wrongFields({ ...adult, ...noContact })).toEqual(["emergency_name", "emergency_phone", "phone"]);
    expect(wrongFields({ ...adult, emergency_phone: "12345" })).toEqual(["emergency_phone"]);
  });

  it("switches on the 20th birthday", () => {
    const today = "2006-12-05";
    const tomorrow = "2006-12-06";
    expect(wrongFields({ ...adult, birth_date: today })).toEqual([]);
    expect(wrongFields({ ...adult, birth_date: tomorrow })).toEqual(["guardian_name", "phone1", "relation"]);
    expect(wrongFields({ ...child, birth_date: today })).toEqual(["emergency_name", "emergency_phone", "phone"]);
    expect(wrongFields({ ...child, birth_date: tomorrow })).toEqual([]);
  });

  it("drops what is left of the other version after the birth date changed", () => {
    const { phone, emergency_name, emergency_phone } = adult;
    const both = { ...child, phone, emergency_name, emergency_phone };
    expect(parse({ ...both, birth_date: adult.birth_date }).contacts).toEqual(parse(adult).contacts);
    expect(parse(both).contacts).toEqual(parse(child).contacts);
    // A bad value in a box that is not on screen does not stop the form either.
    expect(wrongFields({ ...both, birth_date: adult.birth_date, phone2: "12", guardian2_name: "คุณพ่อ" })).toEqual([]);
  });

  it("asks for a guardian while there is no usable birth date", () => {
    expect(wrongFields({ ...adult, birth_date: "" })).toEqual(["birth_date", "guardian_name", "phone1", "relation"]);
    expect(wrongFields({ ...child, birth_date: "0199-03-12" })).toEqual(["birth_date"]);
  });
});
