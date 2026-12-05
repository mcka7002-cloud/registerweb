"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { bkkTimestamp } from "./format";

const uuid = z.guid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^(\d{2}:\d{2})?$/);

// Empty texts and times pass here: `record_injury` / `edit_injury` decide (FIELDS_REQUIRED, TOO_LONG, BAD_TIME).
const fieldsSchema = z.object({
  occurred_date: date,
  occurred_time: time,
  what_happened: z.string().max(4000),
  care_given: z.string().max(4000),
  helpers: z.string().max(1000),
  informed_date: date,
  informed_time: time,
});
type FieldsInput = z.infer<typeof fieldsSchema>;

/** `p_fields` of the injury functions; times are Bangkok clock times on the given dates. */
function toFields(f: FieldsInput) {
  return {
    occurred_at: bkkTimestamp(f.occurred_date, f.occurred_time),
    what_happened: f.what_happened,
    care_given: f.care_given,
    helpers: f.helpers,
    parent_informed_at: bkkTimestamp(f.informed_date, f.informed_time),
  };
}

const recordSchema = fieldsSchema.extend({ session_id: uuid, student_id: uuid });

/** T5 "บันทึก": `record_injury` for a student of the class. */
export async function recordInjury(input: z.input<typeof recordSchema>): Promise<RpcResult<{ id: string }>> {
  await requireRole(...STAFF_ROLES);
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const { session_id, student_id, ...fields } = parsed.data;
  const res = await callRpc<{ id: string }>("record_injury", { p_student: student_id, p_session: session_id, p_fields: toFields(fields) });
  if (res.ok) {
    revalidatePath(`/staff/students/${student_id}`);
    revalidatePath(`/staff/sessions/${session_id}`);
  }
  return res;
}

const editSchema = fieldsSchema.extend({ report_id: uuid, student_id: uuid });

/** D3e "แก้ไข": `edit_injury` keeps the old values in the history. */
export async function editInjury(input: z.input<typeof editSchema>): Promise<RpcResult<Record<string, never>>> {
  await requireRole(...STAFF_ROLES);
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const { report_id, student_id, ...fields } = parsed.data;
  const res = await callRpc<Record<string, never>>("edit_injury", { p_report: report_id, p_fields: toFields(fields) });
  if (res.ok) revalidatePath(`/staff/students/${student_id}`);
  return res;
}
