"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";

const uuid = z.guid();

const bookSchema = z.object({
  student_id: uuid,
  package_id: uuid,
  session_ids: z.array(uuid).min(1),
});

export async function bookSessions(input: z.input<typeof bookSchema>): Promise<RpcResult<{ booked: number }>> {
  await requireRole(...STAFF_ROLES);
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<{ booked: number }>("book_sessions", {
    p_package: parsed.data.package_id,
    p_sessions: parsed.data.session_ids,
  });
  if (res.ok) {
    revalidatePath(`/staff/students/${parsed.data.student_id}`);
    revalidatePath("/staff");
  }
  return res;
}

const cancelSchema = z.object({ student_id: uuid, booking_id: uuid });

export async function cancelBooking(input: z.input<typeof cancelSchema>): Promise<RpcResult<null>> {
  await requireRole(...STAFF_ROLES);
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<null>("cancel_booking", { p_booking: parsed.data.booking_id });
  if (res.ok) {
    revalidatePath(`/staff/students/${parsed.data.student_id}`);
    revalidatePath("/staff");
  }
  return res;
}

const isoDate = z.iso.date();

const chooseSchema = z.object({
  package_id: uuid,
  schedule_ids: z.array(uuid).min(1).max(7),
  first: isoDate,
});

export interface RegularPlanDate {
  date: string;
  starts_at: string;
  ends_at: string;
  schedule_id: string;
  booked_count: number;
  capacity: number | null;
}

export interface RegularPlan {
  dates: RegularPlanDate[];
  last_day: string | null;
  short_by: number;
  booked: number;
}

/** M9b "ยืนยันวันเรียน": the parent picks the weekly classes once; `choose_regular_classes` books them (contract MVP3b). */
export async function chooseRegularClasses(input: z.input<typeof chooseSchema>): Promise<RpcResult<RegularPlan>> {
  await requireRole("customer");
  const parsed = chooseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<RegularPlan>("choose_regular_classes", {
    p_package: parsed.data.package_id,
    p_schedules: parsed.data.schedule_ids,
    p_first: parsed.data.first,
    p_commit: true,
  });
  if (res.ok) revalidatePath("/portal");
  return res;
}

const portalBookSchema = z.object({
  package_id: uuid,
  session_ids: z.array(uuid).min(1).max(31),
});

/**
 * M9c "จอง N ครั้ง": books the picked classes of a single-mode package one by one through `portal_book_session` (each call
 * checks every rule) and stops at the first refusal. `stopped_by` is that refusal's code when some were booked before it.
 */
export async function portalBookSessions(
  input: z.input<typeof portalBookSchema>,
): Promise<RpcResult<{ booked: number; stopped_by: string | null }>> {
  await requireRole("customer");
  const parsed = portalBookSchema.safeParse(input);
  if (!parsed.success || new Set(parsed.data.session_ids).size !== parsed.data.session_ids.length) {
    return { ok: false, code: "INVALID_INPUT" };
  }
  let booked = 0;
  let stoppedBy: string | null = null;
  for (const session of parsed.data.session_ids) {
    const res = await callRpc<{ booked: number }>("portal_book_session", { p_package: parsed.data.package_id, p_session: session });
    if (!res.ok) {
      stoppedBy = res.code;
      break;
    }
    booked += res.data.booked;
  }
  if (booked > 0) revalidatePath("/portal");
  if (booked === 0 && stoppedBy) return { ok: false, code: stoppedBy };
  return { ok: true, data: { booked, stopped_by: stoppedBy } };
}

const changeSchema = z.object({
  student_id: uuid,
  package_id: uuid,
  schedule_ids: z.array(uuid).min(1).max(7),
  from: isoDate,
  commit: z.boolean(),
});

export interface RegularChange extends RegularPlan {
  cancelled: number;
}

/**
 * D3f: staff move a weekly package to other classes from a date (answer 129). `commit: false` is the preview line and
 * books nothing; `true` cancels the bookings from that date and books the new classes.
 */
export async function changeRegularClasses(input: z.input<typeof changeSchema>): Promise<RpcResult<RegularChange>> {
  await requireRole(...STAFF_ROLES);
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<RegularChange>("change_regular_classes", {
    p_package: parsed.data.package_id,
    p_schedules: parsed.data.schedule_ids,
    p_from: parsed.data.from,
    p_commit: parsed.data.commit,
  });
  if (res.ok && parsed.data.commit) {
    revalidatePath(`/staff/students/${parsed.data.student_id}`);
    revalidatePath("/staff");
  }
  return res;
}
