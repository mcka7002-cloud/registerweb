import { beforeEach, describe, expect, it, vi } from "vitest";
import { submitRegistration } from "./actions";

const { insert, single, reportError } = vi.hoisted(() => {
  const single = vi.fn();
  return { single, reportError: vi.fn(async () => {}), insert: vi.fn<(row: unknown) => unknown>(() => ({ select: () => ({ single }) })) };
});
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({ id: "a0000000-0000-0000-0000-000000000005" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: () => ({ insert }) }) }));
vi.mock("@/lib/files/store", () => ({ putFile: vi.fn() }));
vi.mock("@/lib/report-error", () => ({ reportError }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function formData(extra: Record<string, string>): FormData {
  const data = new FormData();
  const values = {
    branch_id: "b0000000-0000-0000-0000-000000000001",
    first_name: "ด.ช.ต้นน้ำ",
    last_name: "ทดสอบ",
    first_name_en: "Tonnam",
    last_name_en: "Thodsob",
    birth_date: "2018-05-01",
    guardian_name: "คุณแม่ ทดสอบ",
    relation: "แม่",
    phone1: "0812345678",
    pdpa_consent: "on",
    ...extra,
  };
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

describe("submitRegistration: health consent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    single.mockResolvedValue({ data: { id: "r1" }, error: null });
  });

  it("sends the three consents with the version of the text", async () => {
    const res = await submitRegistration(null, formData({ medical_notes: "หอบหืด", health_consent: "on" }));
    expect(res).toEqual({ ok: true, data: { id: "r1" } });
    expect(insert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        pdpa_consent: true,
        health_consent: true,
        publish_consent: false,
        consent_version: "2026-12",
        payload: expect.objectContaining({ medical_notes: "หอบหืด" }),
      }),
    );
  });

  it("stores no consent and no note when the parent clears both", async () => {
    await submitRegistration(null, formData({ medical_notes: "  " }));
    expect(insert.mock.calls[0]?.[0]).toMatchObject({ health_consent: false, payload: { medical_notes: null } });
  });

  it("does not write when a note has no consent", async () => {
    const res = await submitRegistration(null, formData({ medical_notes: "หอบหืด" }));
    expect(res).toEqual({ ok: false, code: "INVALID_INPUT", fields: ["health_consent"] });
    expect(insert).not.toHaveBeenCalled();
  });

  it("marks the same field when the database refuses the note", async () => {
    single.mockResolvedValue({ data: null, error: { message: "HEALTH_CONSENT_REQUIRED", code: "P0001" } });
    const res = await submitRegistration(null, formData({}));
    expect(res).toEqual({ ok: false, code: "INVALID_INPUT", fields: ["health_consent"] });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("reports any other database error, so the alert sees that nobody can register", async () => {
    single.mockResolvedValue({ data: null, error: { message: "permission denied", code: "42501" } });
    expect(await submitRegistration(null, formData({}))).toEqual({ ok: false, code: "UNKNOWN" });
    expect(reportError).toHaveBeenCalledExactlyOnceWith("registrations:insert", "42501");
  });
});

describe("submitRegistration: who can be reached (#110)", () => {
  const payload = () => (insert.mock.calls[0]?.[0] as { payload: Record<string, unknown> }).payload;
  const adult = {
    birth_date: "1997-03-12",
    guardian_name: "",
    relation: "",
    phone1: "",
    phone: "089-111-2222",
    emergency_name: "คุณเอ ตัวอย่าง",
    emergency_phone: "081-999-8888",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    single.mockResolvedValue({ data: { id: "r1" }, error: null });
  });

  it("sends both guardians of a child, and no contact fields of an adult", async () => {
    await submitRegistration(null, formData({ guardian2_name: "คุณพ่อ", guardian2_relation: "พ่อ", guardian2_phone: "082-345-6789" }));
    expect(payload().guardians).toEqual([
      { full_name: "คุณแม่ ทดสอบ", relation: "แม่", phones: ["0812345678"] },
      { full_name: "คุณพ่อ", relation: "พ่อ", phones: ["0823456789"] },
    ]);
    expect(payload()).not.toHaveProperty("phone");
    expect(payload()).not.toHaveProperty("emergency_name");
  });

  it("sends an adult with an empty guardian list, the own number and the emergency contact", async () => {
    expect(await submitRegistration(null, formData(adult))).toEqual({ ok: true, data: { id: "r1" } });
    expect(payload()).toMatchObject({
      guardians: [],
      phone: "0891112222",
      emergency_name: "คุณเอ ตัวอย่าง",
      emergency_phone: "0819998888",
    });
  });

  it("does not write an adult without an emergency contact", async () => {
    const res = await submitRegistration(null, formData({ ...adult, emergency_name: "", emergency_phone: "" }));
    expect(res).toEqual({ ok: false, code: "INVALID_INPUT", fields: ["emergency_name", "emergency_phone"] });
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([
    ["GUARDIAN_REQUIRED", ["guardian_name", "relation", "phone1"]],
    ["EMERGENCY_REQUIRED", ["phone", "emergency_name", "emergency_phone"]],
    ["FIELDS_REQUIRED", ["birth_date"]],
  ])("marks the fields when the database answers %s, without an alert", async (message, fields) => {
    single.mockResolvedValue({ data: null, error: { message, code: "P0001" } });
    expect(await submitRegistration(null, formData({}))).toEqual({ ok: false, code: "INVALID_INPUT", fields });
    expect(reportError).not.toHaveBeenCalled();
  });
});
