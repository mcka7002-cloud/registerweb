"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { CONSENT_VERSION } from "./consent";

const schema = z.object({
  student_id: z.guid(),
  kind: z.enum(["health", "publish"]),
  granted: z.boolean(),
  note: z.string().trim().max(200).optional(),
});
export type SetConsentInput = z.input<typeof schema>;

/**
 * Gives or withdraws one consent of a child: the linked parent in the portal, or staff of the branch from a paper form
 * (`note` says which; the database refuses staff without one). Turning health off deletes the health note from the
 * student and from the original application.
 */
export async function setConsent(input: SetConsentInput): Promise<RpcResult<null>> {
  const me = await requireRole("customer", ...STAFF_ROLES);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "BAD_INPUT" };
  const { student_id, kind, granted, note } = parsed.data;
  const res = await callRpc<null>("set_consent", {
    p_student: student_id,
    p_kind: kind,
    p_granted: granted,
    p_version: CONSENT_VERSION,
    p_note: me.role === "customer" ? null : note || null,
  });
  if (res.ok) {
    revalidatePath("/portal");
    revalidatePath(`/staff/students/${student_id}`);
    revalidatePath("/staff/registrations", "layout");
    revalidatePath("/staff/sessions", "layout");
  }
  return res;
}
