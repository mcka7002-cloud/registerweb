"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";

// Who may do what to which student is checked by the SQL functions themselves (contract MVP3c).
const uuid = z.guid();
const anyone = ["customer", ...STAFF_ROLES] as const;

function refresh() {
  revalidatePath("/portal");
  revalidatePath("/staff", "layout");
}

export interface LeaveOutcome {
  /** right = a make-up right, lost = the session is gone, free = unlimited package */
  outcome: "right" | "lost" | "free";
  deadline: string | null;
  left: number | null;
  total: number | null;
}

const leaveSchema = z.object({ booking_id: uuid, commit: z.boolean() });

/** `commit: false` only says what the leave would give; `true` records it. */
export async function takeLeave(input: z.input<typeof leaveSchema>): Promise<RpcResult<LeaveOutcome>> {
  await requireRole(...anyone);
  const parsed = leaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<LeaveOutcome>("take_leave", { p_booking: parsed.data.booking_id, p_commit: parsed.data.commit });
  if (res.ok && parsed.data.commit) refresh();
  return res;
}

export interface MakeupOption {
  id: string;
  class_date: string;
  starts_at: string;
  ends_at: string;
  /** seats left; null = no limit, 0 or less = full */
  free: number | null;
}

export async function makeupOptions(rightId: string): Promise<RpcResult<MakeupOption[]>> {
  await requireRole(...anyone);
  if (!uuid.safeParse(rightId).success) return { ok: false, code: "INVALID_INPUT" };
  return callRpc<MakeupOption[]>("makeup_options", { p_right: rightId });
}

const bookSchema = z.object({ right_id: uuid, session_id: uuid });

export async function bookMakeup(input: z.input<typeof bookSchema>): Promise<RpcResult<{ booking_id: string }>> {
  await requireRole(...anyone);
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<{ booking_id: string }>("book_makeup", {
    p_right: parsed.data.right_id,
    p_session: parsed.data.session_id,
  });
  if (res.ok) refresh();
  return res;
}

const grantSchema = z.object({ booking_id: uuid, reason: z.string().trim().min(1).max(200) });

export async function grantMakeup(input: z.input<typeof grantSchema>): Promise<RpcResult<{ deadline: string }>> {
  await requireRole(...STAFF_ROLES);
  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "REASON_REQUIRED" };
  const res = await callRpc<{ deadline: string }>("grant_makeup", {
    p_booking: parsed.data.booking_id,
    p_reason: parsed.data.reason,
  });
  if (res.ok) refresh();
  return res;
}
