"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { FOLLOW_UP_RESULTS } from "./shared";

const callSchema = z.object({
  student_id: z.guid(),
  result: z.enum(FOLLOW_UP_RESULTS),
  // The 300-character limit is the database's (NOTE_TOO_LONG); this only stops a runaway body.
  note: z.string().max(2000),
});

/** D11b · บันทึกการโทร: one call row through `log_follow_up_call` (staff who see the student). */
export async function logFollowUpCall(input: z.input<typeof callSchema>): Promise<RpcResult<{ id: string }>> {
  const parsed = callSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: parsed.error.issues.some((i) => i.path[0] === "result") ? "BAD_RESULT" : "INVALID_INPUT" };
  await requireRole(...STAFF_ROLES);
  const res = await callRpc<{ id: string }>("log_follow_up_call", {
    p_student: parsed.data.student_id,
    p_result: parsed.data.result,
    p_note: parsed.data.note,
  });
  if (res.ok) revalidatePath("/staff/follow-up");
  return res;
}
