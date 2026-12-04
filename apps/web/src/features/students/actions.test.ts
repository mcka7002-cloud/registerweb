import { beforeEach, describe, expect, it, vi } from "vitest";
import { approveRegistration, updateStudent, type ApproveInput, type UpdateStudentInput } from "./actions";

const { callRpc } = vi.hoisted(() => ({ callRpc: vi.fn<(fn: string, args: Record<string, unknown>) => Promise<unknown>>() }));
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({ id: "a1" }), STAFF_ROLES: ["admin", "branch_manager", "teacher"] }));
vi.mock("@/lib/rpc", () => ({ callRpc }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ID = "c0000000-0000-0000-0000-000000000001";
const mother = { full_name: "คุณแม่", nickname: "", relation: "แม่", phones: ["0812345678"] };
const father = { full_name: "คุณพ่อ", nickname: "", relation: "พ่อ", phones: ["0823456789"] };

beforeEach(() => {
  vi.clearAllMocks();
  callRpc.mockResolvedValue({ ok: true, data: { student_id: ID, code: "S00001" } });
});

describe("approveRegistration", () => {
  const approve = (student: Partial<ApproveInput["student"]>) =>
    approveRegistration({
      registration_id: ID,
      student: {
        first_name: "ต้นน้ำ",
        last_name: "ทดสอบ",
        first_name_en: "Tonnam",
        last_name_en: "Thodsob",
        nickname: "",
        birth_date: "2018-05-01",
        gender: "",
        height_cm: "",
        weight_kg: "",
        uniform_size: "",
        medical_notes: "",
        phone: "",
        emergency_name: "",
        emergency_phone: "",
        guardians: [mother],
        ...student,
      },
    });
  const sent = () => callRpc.mock.calls[0]?.[1]?.p_student;

  it("passes both guardians of a child on", async () => {
    expect(await approve({ guardians: [mother, father] })).toMatchObject({ ok: true });
    expect(sent()).toMatchObject({ guardians: [mother, father] });
  });

  it("refuses a child whose last guardian was taken out", async () => {
    expect(await approve({ guardians: [] })).toEqual({ ok: false, code: "GUARDIAN_REQUIRED" });
    expect(callRpc).not.toHaveBeenCalled();
  });

  it("takes an adult without a guardian, with the own number and the emergency contact", async () => {
    const contact = { phone: "0891112222", emergency_name: "คุณเอ", emergency_phone: "0819998888" };
    expect(await approve({ birth_date: "1997-03-12", guardians: [], ...contact })).toMatchObject({ ok: true });
    expect(sent()).toMatchObject({ guardians: [], ...contact });
  });
});

describe("updateStudent", () => {
  const fields: UpdateStudentInput["fields"] = {
    nickname: "",
    first_name: "ต้นน้ำ",
    last_name: "ทดสอบ",
    first_name_en: "",
    last_name_en: "",
    height_cm: "",
    weight_kg: "",
    uniform_size: "",
    phone: "0891112222",
    emergency_name: "",
    emergency_phone: "",
  };

  it("saves an old student who has no English name yet, with the own number", async () => {
    expect(await updateStudent({ student_id: ID, fields })).toMatchObject({ ok: true });
    expect(callRpc).toHaveBeenCalledExactlyOnceWith("update_student", { p_student: ID, p_fields: fields });
  });

  it("still needs the Thai names", async () => {
    expect(await updateStudent({ student_id: ID, fields: { ...fields, last_name: " " } })).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(callRpc).not.toHaveBeenCalled();
  });
});
