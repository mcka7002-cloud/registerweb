"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";

// Count, format and repeats are checked by `update_my_phones` (PHONES_REQUIRED, TOO_MANY_PHONES, BAD_PHONE, DUPLICATE_PHONE).
const schema = z.object({ phones: z.array(z.string().max(40)).max(10) });

/** M10 "บันทึก": the account's numbers on every guardian row it has; the first one is the main number. */
export async function updateMyPhones(input: z.input<typeof schema>): Promise<RpcResult<{ updated: number }>> {
  await requireRole("customer");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const res = await callRpc<{ updated: number }>("update_my_phones", { p_phones: parsed.data.phones });
  if (res.ok) revalidatePath("/portal/contact");
  return res;
}
