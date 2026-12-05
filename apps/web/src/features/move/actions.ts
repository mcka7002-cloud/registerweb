"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ClassType } from "@registerweb/domain";
import { listStudentPackages } from "@/features/students/queries";
import { requireRole } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

const moveSchema = z.object({
  studentId: z.guid(),
  branchId: z.guid(),
  withPackages: z.boolean(),
  reason: z.string().trim().min(1).max(500),
});

/** `cancelled`: booked classes, `packages`: the ones that moved along. */
type MoveResult = { cancelled: number; packages: number };
/** `missing`: with `CLASS_TYPE_UNAVAILABLE`, the class types the new branch does not teach. */
type MoveResponse = { ok: true; data: MoveResult } | { ok: false; code: string; missing?: ClassType[] };

/** Only for the text after a refusal: asks the database about each class type of the student's packages. */
async function missingClassTypes(studentId: string, branchId: string): Promise<ClassType[]> {
  const packages = await listStudentPackages(studentId);
  const types = [...new Set(packages.filter((p) => p.status === "active" && p.remaining !== 0).flatMap((p) => p.class_types))];
  const taught = await Promise.all(types.map((x) => callRpc<boolean>("branch_teaches", { p_branch: branchId, p_types: [x] })));
  return types.filter((_, i) => {
    const res = taught[i];
    return res.ok && !res.data;
  });
}

/** Admin moves a student to another branch (reason required) via `move_student`, which decides and writes the history. */
export async function moveStudent(input: z.input<typeof moveSchema>): Promise<MoveResponse> {
  await requireRole("admin");
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) {
    const reasonMissing = parsed.error.issues.some((i) => i.path[0] === "reason");
    return { ok: false, code: reasonMissing ? "REASON_REQUIRED" : "BAD_INPUT" };
  }
  const { studentId, branchId, withPackages, reason } = parsed.data;
  const res = await callRpc<MoveResult>("move_student", {
    p_student: studentId,
    p_branch: branchId,
    p_with_packages: withPackages,
    p_reason: reason,
  });
  if (!res.ok) {
    return res.code === "CLASS_TYPE_UNAVAILABLE" ? { ...res, missing: await missingClassTypes(studentId, branchId) } : res;
  }
  revalidatePath(`/staff/students/${studentId}`);
  revalidatePath("/staff/students");
  revalidatePath("/staff/sessions");
  revalidatePath("/staff");
  return res;
}
