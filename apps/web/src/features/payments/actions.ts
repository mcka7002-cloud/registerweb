"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { putFile } from "@/lib/files/store";
import { todayInBangkok } from "@/lib/utils";
import { SLIP_MAX_BYTES, SLIP_TYPES } from "./shared";
import { transferDateProblem } from "./transfer-date";

const purchaseSchema = z.object({
  student_id: z.guid(),
  template_id: z.guid(),
  with_membership: z.enum(["0", "1"]).transform((v) => v === "1"),
  method: z.enum(["transfer", "promptpay"]),
});

export interface PurchaseResult {
  order_id: string;
  total: number;
}

/**
 * Parent submits a purchase with a slip (FormData: student_id, template_id, with_membership "0"|"1",
 * method, transferred_on YYYY-MM-DD, slip). Stores the slip in R2 at `slips/<user id>/<uuid>.<ext>`, then calls
 * `request_package_purchase`, which checks the day again.
 */
export async function submitPurchase(form: FormData): Promise<RpcResult<PurchaseResult>> {
  const me = await requireRole("customer");
  const parsed = purchaseSchema.safeParse({
    student_id: form.get("student_id"),
    template_id: form.get("template_id"),
    with_membership: form.get("with_membership"),
    method: form.get("method"),
  });
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };

  const transferredOn = String(form.get("transferred_on") ?? "");
  if (transferDateProblem(transferredOn, todayInBangkok())) return { ok: false, code: "BAD_TRANSFER_DATE" };

  const slip = form.get("slip");
  if (!(slip instanceof File) || slip.size === 0) return { ok: false, code: "SLIP_REQUIRED" };
  const ext = SLIP_TYPES[slip.type];
  if (!ext || slip.size > SLIP_MAX_BYTES) return { ok: false, code: "SLIP_INVALID" };

  const path = `${me.id}/${crypto.randomUUID()}.${ext}`;
  try {
    await putFile("slips", path, slip);
  } catch (err) {
    console.error("[submitPurchase] upload", err);
    return { ok: false, code: "UPLOAD_FAILED" };
  }

  const res = await callRpc<PurchaseResult>("request_package_purchase", {
    p_student: parsed.data.student_id,
    p_template: parsed.data.template_id,
    p_with_membership: parsed.data.with_membership,
    p_method: parsed.data.method,
    p_slip_path: path,
    p_transferred_on: transferredOn,
  });
  if (res.ok) {
    revalidatePath("/portal");
    revalidatePath(`/portal/buy/${parsed.data.student_id}`);
  }
  return res;
}

const reviewSchema = z
  .object({
    order_id: z.guid(),
    approve: z.boolean(),
    reason: z.string().trim().max(500).optional(),
    /** The day on the slip, only when staff changed it. The database checks it against the day the slip was sent. */
    transferred_on: z.iso.date({ error: "BAD_TRANSFER_DATE" }).optional(),
  })
  .refine((v) => v.approve || (v.reason ?? "").length > 0, { message: "REASON_REQUIRED" });
export type ReviewInput = z.input<typeof reviewSchema>;

export interface ReviewResult {
  order_id?: string;
  document_id?: string;
  doc_no?: string;
  total?: number;
}

/** Staff approves (records payment + receipt, with a corrected transfer day if given) or rejects (with a reason) a pending slip order. */
export async function reviewOrder(input: ReviewInput): Promise<RpcResult<ReviewResult>> {
  await requireRole(...STAFF_ROLES);
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    const code = parsed.error.issues.map((i) => i.message).find((m) => m === "REASON_REQUIRED" || m === "BAD_TRANSFER_DATE");
    return { ok: false, code: code ?? "INVALID_INPUT" };
  }
  const res = await callRpc<ReviewResult>("review_order", {
    p_order: parsed.data.order_id,
    p_approve: parsed.data.approve,
    p_reason: parsed.data.approve ? null : parsed.data.reason,
    p_transferred_on: (parsed.data.approve && parsed.data.transferred_on) || null,
  });
  if (res.ok) revalidatePath("/staff/payments");
  return res;
}
