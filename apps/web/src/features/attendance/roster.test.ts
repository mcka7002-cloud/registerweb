import { describe, expect, it } from "vitest";
import { rosterRows, type AttendanceSource, type StudentEmbed } from "./roster";

const student = (id: string, nickname: string | null, medical_notes: string | null = null): StudentEmbed => ({
  id,
  code: `50000${id}`,
  first_name: `ชื่อ${id}`,
  last_name: "ทดสอบ",
  nickname,
  belt_rank_id: 1,
  belt_ranks: { name_th: "สายขาว" },
  medical_notes,
  health_consent_at: "2026-12-04T03:00:00Z",
  emergency_name: null,
  emergency_phone: null,
  guardians: [],
});

const attendance = (student_id: string, students: StudentEmbed | null, voided_at: string | null = null): AttendanceSource => ({
  id: `a-${student_id}-${voided_at ?? "ok"}`,
  student_id,
  method: "manual",
  reason: "ลืมบัตร",
  is_trial: false,
  recorded_at: "2026-12-05T10:00:00Z",
  recorder: { full_name: "ครูเอ ทดสอบ" },
  voided_at,
  void_reason: voided_at ? "เช็คชื่อผิดคน" : null,
  voider: null,
  students,
});

describe("rosterRows", () => {
  it("joins a booking with its check-in and sorts by nickname, or by name without one", () => {
    const { rows } = rosterRows(
      [
        { student_id: "1", status: "attended", students: student("1", "มะลิ") },
        { student_id: "2", status: "booked", students: [student("2", "ก้อง")] },
        { student_id: "3", status: "booked", students: student("3", null) },
      ],
      [attendance("1", student("1", "มะลิ"))],
    );
    expect(rows.map((r) => [r.student?.nickname ?? r.student?.name, r.bookingStatus, r.attendances.length])).toEqual([
      ["ก้อง", "booked", 0],
      ["ชื่อ3 ทดสอบ", "booked", 0],
      ["มะลิ", "attended", 1],
    ]);
  });

  it("keeps a student who moved away as a row without any detail, after the others, and counts it", () => {
    const { rows, booked, checkedIn } = rosterRows(
      [
        { student_id: "9", status: "attended", students: null },
        { student_id: "1", status: "booked", students: student("1", "มะลิ") },
      ],
      [attendance("9", null)],
    );
    expect(rows.map((r) => r.student?.nickname ?? null)).toEqual(["มะลิ", null]);
    expect(rows[1]).toMatchObject({ key: "9", student: null, bookingStatus: "attended" });
    expect(rows[1].attendances).toHaveLength(1);
    expect({ booked, checkedIn }).toEqual({ booked: 2, checkedIn: 1 });
  });

  it("keeps a check-in without a booking, with or without its student", () => {
    const { rows, booked, checkedIn } = rosterRows([], [attendance("9", null), attendance("1", student("1", "มะลิ"))]);
    expect(rows.map((r) => [r.student?.nickname ?? null, r.bookingStatus])).toEqual([
      ["มะลิ", null],
      [null, null],
    ]);
    expect({ booked, checkedIn }).toEqual({ booked: 0, checkedIn: 2 });
  });

  it("shows absences and voided check-ins without counting them", () => {
    const { rows, booked, checkedIn } = rosterRows(
      [
        { student_id: "1", status: "absent", students: student("1", "มะลิ") },
        { student_id: "9", status: "booked", students: null },
      ],
      [attendance("9", null, "2026-12-05T11:00:00Z")],
    );
    expect(rows).toHaveLength(2);
    expect(rows[1].attendances[0]).toMatchObject({ recordedBy: "ครูเอ ทดสอบ", void_reason: "เช็คชื่อผิดคน", voidedBy: null });
    expect({ booked, checkedIn }).toEqual({ booked: 1, checkedIn: 0 });
  });

  it("gives the health mark only with the student", () => {
    const { rows } = rosterRows(
      [
        { student_id: "1", status: "booked", students: student("1", "มะลิ", "หอบหืด") },
        { student_id: "9", status: "booked", students: null },
      ],
      [],
    );
    expect(rows.map((r) => r.student?.care?.note ?? null)).toEqual(["หอบหืด", null]);
  });
});
