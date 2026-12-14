"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { ALL_BRANCHES } from "./shared";

const postSchema = z.object({
  branch: z.union([z.literal(ALL_BRANCHES), z.guid()]),
  // Empty, too long and the date range are the database's to refuse (BODY_REQUIRED, BODY_TOO_LONG, BAD_DATE).
  body: z.string().max(2000),
  show_until: z.iso.date(),
  important: z.boolean(),
});

/** D12b · ลงประกาศ through `post_notice`: an admin for any branch or all of them, a teacher for their own branch. */
export async function postNotice(input: z.input<typeof postSchema>): Promise<RpcResult<{ id: string }>> {
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { ok: false, code: field === "show_until" ? "BAD_DATE" : "INVALID_INPUT" };
  }
  await requireRole("admin", "teacher");
  const res = await callRpc<{ id: string }>("post_notice", {
    p_branch: parsed.data.branch === ALL_BRANCHES ? null : parsed.data.branch,
    p_body: parsed.data.body,
    p_show_until: parsed.data.show_until,
    p_important: parsed.data.important,
  });
  if (res.ok) revalidatePath("/staff/notices");
  return res;
}

const editSchema = z.object({
  notice_id: z.guid(),
  // Same limits as a new notice; the database answers BODY_REQUIRED, BODY_TOO_LONG, BAD_DATE, NO_CHANGE, NOTICE_ENDED,
  // and IMPORTANT_EXISTS when another important notice already shows to the same parents.
  body: z.string().max(2000),
  show_until: z.iso.date(),
  important: z.boolean(),
});

/**
 * D12c · แก้ประกาศ through `edit_notice` (answer 145): a notice that still shows, its text and last day. The old text
 * stays in the history. Same people as "เอาลง": admins any notice, a teacher only their own branch's.
 */
export async function editNotice(input: z.input<typeof editSchema>): Promise<RpcResult<Record<string, never>>> {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { ok: false, code: field === "show_until" ? "BAD_DATE" : "INVALID_INPUT" };
  }
  await requireRole("admin", "teacher");
  const res = await callRpc<Record<string, never>>("edit_notice", {
    p_notice: parsed.data.notice_id,
    p_body: parsed.data.body,
    p_show_until: parsed.data.show_until,
    p_important: parsed.data.important,
  });
  if (res.ok) revalidatePath("/staff/notices");
  return res;
}

const takeDownSchema = z.object({ notice_id: z.guid() });

/** D12 · เอาลง through `take_down_notice`: admins any notice, a teacher only their own branch's. */
export async function takeDownNotice(input: z.input<typeof takeDownSchema>): Promise<RpcResult<Record<string, never>>> {
  const parsed = takeDownSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  await requireRole("admin", "teacher");
  const res = await callRpc<Record<string, never>>("take_down_notice", { p_notice: parsed.data.notice_id });
  if (res.ok) revalidatePath("/staff/notices");
  return res;
}
