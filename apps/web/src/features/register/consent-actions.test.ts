import { beforeEach, describe, expect, it, vi } from "vitest";
import { setConsent } from "./consent-actions";

const { callRpc, requireRole } = vi.hoisted(() => ({ callRpc: vi.fn(), requireRole: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireRole, STAFF_ROLES: ["admin", "branch_manager", "teacher"] }));
vi.mock("@/lib/rpc", () => ({ callRpc }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const STUDENT = "11111111-0000-0000-0000-000000000009";

describe("setConsent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    callRpc.mockResolvedValue({ ok: true, data: {} });
  });

  it("lets parents and staff in, never the kiosk", async () => {
    requireRole.mockResolvedValue({ role: "customer" });
    await setConsent({ student_id: STUDENT, kind: "publish", granted: true });
    expect(requireRole).toHaveBeenCalledExactlyOnceWith("customer", "admin", "branch_manager", "teacher");
  });

  it("sends the current version, and no note for a parent", async () => {
    requireRole.mockResolvedValue({ role: "customer" });
    const res = await setConsent({ student_id: STUDENT, kind: "health", granted: false, note: "ข้อความที่ผู้ปกครองไม่ได้พิมพ์" });
    expect(res.ok).toBe(true);
    expect(callRpc).toHaveBeenCalledExactlyOnceWith("set_consent", {
      p_student: STUDENT,
      p_kind: "health",
      p_granted: false,
      p_version: "2026-12",
      p_note: null,
    });
  });

  it("sends the source of the paper form for staff and passes on the database's refusal", async () => {
    requireRole.mockResolvedValue({ role: "teacher" });
    await setConsent({ student_id: STUDENT, kind: "health", granted: true, note: " แบบฟอร์มกระดาษ 4 ธ.ค. " });
    expect(callRpc).toHaveBeenCalledWith("set_consent", expect.objectContaining({ p_note: "แบบฟอร์มกระดาษ 4 ธ.ค." }));

    callRpc.mockResolvedValue({ ok: false, code: "REASON_REQUIRED" });
    expect(await setConsent({ student_id: STUDENT, kind: "health", granted: true })).toEqual({ ok: false, code: "REASON_REQUIRED" });
  });

  it.each([
    { student_id: "x", kind: "health", granted: true },
    { student_id: STUDENT, kind: "pdpa", granted: false },
    { student_id: STUDENT, kind: "health", granted: "no" },
  ])("refuses bad input without calling the database: %j", async (input) => {
    requireRole.mockResolvedValue({ role: "customer" });
    expect(await setConsent(input as never)).toEqual({ ok: false, code: "BAD_INPUT" });
    expect(callRpc).not.toHaveBeenCalled();
  });
});
