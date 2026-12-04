"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { CLAIM_FIELDS, claimDetails, fieldsForCode, isClaimToken, type ClaimField, type ClaimInfo } from "./details";
import { OLD_STUDENT_FIELDS, type OldStudentField } from "./old-student";

const INVALID_INPUT: RpcResult<never> = { ok: false, code: "BAD_INPUT" };

/** The QR of one student, as `open_student_claim` returns it. */
export interface Claim {
  token: string;
  expires_at: string;
  show_until: string;
}

const cell = z.string().max(200);
const addSchema = z.object({
  branchId: z.guid(),
  row: z.object(Object.fromEntries(OLD_STUDENT_FIELDS.map((f) => [f, cell])) as Record<OldStudentField, typeof cell>),
});

export interface OldStudentError {
  field: string;
  code: string;
}
export interface AddOldStudentResult {
  errors: OldStudentError[];
  created?: { studentId: string; code: string; claim: RpcResult<Claim> };
}

/**
 * Creates one old student (`add_old_student`) and opens the QR for the parent. Both in one call: when only the QR fails, the
 * student is there and the page says so, instead of a second try making the child twice.
 */
export async function addOldStudent(input: z.input<typeof addSchema>): Promise<RpcResult<AddOldStudentResult>> {
  await requireRole(...STAFF_ROLES);
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const res = await callRpc<{ errors: OldStudentError[]; student_id?: string; code?: string }>("add_old_student", {
    p_branch: parsed.data.branchId,
    p_row: parsed.data.row,
  });
  if (!res.ok) return res;
  const { errors, student_id: studentId, code } = res.data;
  if (!studentId || !code) return { ok: true, data: { errors } };
  revalidatePath("/staff/students");
  const claim = await callRpc<Claim>("open_student_claim", { p_student: studentId });
  return { ok: true, data: { errors: [], created: { studentId, code, claim } } };
}

/** The student's unused QR, or a new one, and shows it on the branch's check-in iPad for 10 minutes. */
export async function openClaim(studentId: string): Promise<RpcResult<Claim>> {
  await requireRole(...STAFF_ROLES);
  if (!z.guid().safeParse(studentId).success) return INVALID_INPUT;
  return callRpc<Claim>("open_student_claim", { p_student: studentId });
}

/** Takes the QR off the check-in iPad ("เอาออกจาก iPad" of the staff, "ปิด QR" on the iPad itself). The QR still works. */
export async function hideClaim(studentId: string): Promise<RpcResult<unknown>> {
  await requireRole("kiosk", ...STAFF_ROLES);
  if (!z.guid().safeParse(studentId).success) return INVALID_INPUT;
  return callRpc("hide_student_claim", { p_student: studentId });
}

const unlinkSchema = z.object({
  studentId: z.guid(),
  accountId: z.guid(),
  wrongPerson: z.boolean(),
  reason: z.string().trim().max(500),
});

/** Removes the link to a parent's account; `wrongPerson` also removes what that account filled in and consented to. */
export async function unlinkParent(input: z.input<typeof unlinkSchema>): Promise<RpcResult<unknown>> {
  await requireRole(...STAFF_ROLES);
  const parsed = unlinkSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const v = parsed.data;
  const res = await callRpc("unlink_parent", {
    p_student: v.studentId,
    p_account: v.accountId,
    p_wrong_person: v.wrongPerson,
    p_reason: v.reason,
  });
  if (res.ok) revalidatePath(`/staff/students/${v.studentId}`);
  return res;
}

export type ClaimStudentResult = { ok: true; studentId: string } | { ok: false; code: string; fields: ClaimField[] };

/**
 * Links the signed-in parent to the child of the QR. `claim_info` is read again, so what is required follows the database and
 * not the page that was sent, and `claim_student` has the last word.
 */
export async function claimStudent(token: string, form: FormData): Promise<ClaimStudentResult> {
  await requireRole("customer");
  if (typeof token !== "string" || !isClaimToken(token)) return { ok: false, code: "CLAIM_INVALID", fields: [] };
  const info = await callRpc<ClaimInfo>("claim_info", { p_token: token });
  if (!info.ok) return { ok: false, code: info.code, fields: [] };

  const raw: Partial<Record<ClaimField, string>> = {};
  for (const f of CLAIM_FIELDS) {
    const value = form.get(f);
    if (typeof value === "string") raw[f] = value;
  }
  const parsed = claimDetails(raw, info.data);
  if (!parsed.ok) return { ok: false, code: "INVALID_INPUT", fields: parsed.fields };

  const res = await callRpc<{ student_id: string }>("claim_student", { p_token: token, p_details: parsed.details });
  if (!res.ok) return { ok: false, code: res.code, fields: fieldsForCode(res.code) };
  revalidatePath("/portal");
  return { ok: true, studentId: res.data.student_id };
}
