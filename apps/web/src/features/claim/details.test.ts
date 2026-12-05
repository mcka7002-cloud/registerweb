import { describe, expect, it } from "vitest";
import { CONSENT_VERSION } from "@/features/register/consent";
import { CLAIM_FIELDS, claimDetails, claimPath, fieldsForCode, isClaimToken, type ClaimInfo } from "./details";

const child: ClaimInfo = {
  name: "ด.ญ.ใบบัว ทดสอบ",
  nickname: null,
  branch: "สาขาหลัก",
  belt_rank_id: 1,
  adult: false,
  needs_names: true,
  needs_consent: true,
};
const adult: ClaimInfo = { ...child, name: "ปลื้ม ทดสอบ", adult: true };

const childForm = {
  first_name_en: " Baibua ",
  last_name_en: "Thodsob",
  nickname: "",
  medical_notes: "",
  guardian_name: " คุณแม่ ทดสอบ",
  relation: "แม่",
  phone: "081-234 5678",
  pdpa: "on",
};

describe("claimDetails", () => {
  it("sends a child with the parent as guardian, digits only in the phone", () => {
    expect(claimDetails(childForm, child)).toEqual({
      ok: true,
      details: {
        first_name_en: "Baibua",
        last_name_en: "Thodsob",
        guardian: { full_name: "คุณแม่ ทดสอบ", relation: "แม่", phones: ["0812345678"] },
        pdpa: true,
        health: false,
        publish: false,
        version: CONSENT_VERSION,
      },
    });
  });

  it("names every empty field of a child, and none of an adult's", () => {
    expect(claimDetails({}, child)).toEqual({
      ok: false,
      fields: ["first_name_en", "last_name_en", "guardian_name", "relation", "phone", "pdpa"],
    });
  });

  it("asks an adult for the own phone and an emergency contact, never for a guardian", () => {
    expect(claimDetails({ first_name_en: "Pluem", last_name_en: "Thodsob", pdpa: "on" }, adult)).toEqual({
      ok: false,
      fields: ["phone", "emergency_name", "emergency_phone"],
    });
    const r = claimDetails(
      {
        first_name_en: "Pluem",
        last_name_en: "Thodsob",
        phone: "0811111111",
        emergency_name: "พี่เอ",
        emergency_phone: "02 111 2222",
        guardian_name: "ไม่ควรส่ง",
        pdpa: "on",
        publish: "on",
      },
      adult,
    );
    expect(r).toMatchObject({
      ok: true,
      details: { phone: "0811111111", emergency_name: "พี่เอ", emergency_phone: "021112222", publish: true },
    });
    expect(r.ok && "guardian" in r.details).toBe(false);
  });

  it.each(["12345", "1812345678", "08123456789", "โทร 081"])("refuses the phone %j", (phone) => {
    expect(claimDetails({ ...childForm, phone }, child)).toEqual({ ok: false, fields: ["phone"] });
  });

  it("needs the health consent for a health note, also when another field is wrong", () => {
    expect(claimDetails({ ...childForm, medical_notes: "หอบหืด" }, child)).toEqual({ ok: false, fields: ["health"] });
    expect(claimDetails({ ...childForm, medical_notes: "หอบหืด", relation: "" }, child)).toEqual({ ok: false, fields: ["health", "relation"] });
    expect(claimDetails({ ...childForm, medical_notes: " หอบหืด ", health: "on" }, child)).toMatchObject({
      ok: true,
      details: { medical_notes: "หอบหืด", health: true },
    });
  });

  it("leaves names and consents to the first parent when they are already there", () => {
    const second = { ...child, nickname: "บัว", needs_names: false, needs_consent: false };
    expect(claimDetails({ ...childForm, medical_notes: "หอบหืด", nickname: "อื่น" }, second)).toEqual({
      ok: true,
      details: { guardian: { full_name: "คุณแม่ ทดสอบ", relation: "แม่", phones: ["0812345678"] } },
    });
  });
});

describe("fieldsForCode", () => {
  it("points a database refusal at fields that are on the form", () => {
    expect(fieldsForCode("PDPA_REQUIRED")).toEqual(["pdpa"]);
    expect(fieldsForCode("HEALTH_CONSENT_REQUIRED")).toEqual(["health"]);
    expect(fieldsForCode("ACCOUNT_LIMIT")).toEqual([]);
    for (const code of ["FIELDS_REQUIRED", "GUARDIAN_REQUIRED", "EMERGENCY_REQUIRED"]) {
      const fields = fieldsForCode(code);
      expect(fields.length).toBeGreaterThan(0);
      expect(fields.every((f) => CLAIM_FIELDS.includes(f))).toBe(true);
    }
  });
});

describe("claim link", () => {
  const token = "ab12".repeat(8);
  it("takes only the 32 hex digits of open_student_claim", () => {
    expect(isClaimToken(token)).toBe(true);
    for (const bad of ["", token.slice(1), `${token}0`, token.toUpperCase(), "../portal"]) expect(isClaimToken(bad)).toBe(false);
    expect(claimPath(token)).toBe(`/claim/${token}`);
  });
});
