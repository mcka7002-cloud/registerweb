import { fileUrl } from "@/lib/files/access";
import { createClient } from "@/lib/supabase/server";

export interface PurchaseContext {
  /** Students linked to this account: "เปลี่ยนคน" shows only when there is more than one. */
  studentCount: number;
  /** Template of the student's latest package, marked "ซื้อครั้งก่อน" in step 1. */
  lastTemplateId: string | null;
  /** Same-origin URL of the slip on the order waiting for review (the uploader may always read it). */
  pendingSlipUrl: string | null;
}

/** Extra reads for the parent purchase page (session client, RLS-scoped: own links, own students, own orders). */
export async function getPurchaseContext(accountId: string, studentId: string): Promise<PurchaseContext> {
  const supabase = await createClient();
  const [linksRes, lastRes, orderRes] = await Promise.all([
    supabase.from("student_accounts").select("student_id", { count: "exact", head: true }).eq("account_id", accountId),
    supabase
      .from("student_packages")
      .select("template_id")
      .eq("student_id", studentId)
      .not("template_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("slip_path, order_items!inner(student_id)")
      .eq("account_id", accountId)
      .eq("status", "pending_review")
      .eq("order_items.student_id", studentId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (linksRes.error) console.error("[getPurchaseContext] student_accounts", linksRes.error);
  if (lastRes.error) console.error("[getPurchaseContext] student_packages", lastRes.error);
  if (orderRes.error) console.error("[getPurchaseContext] orders", orderRes.error);

  const slipPath = orderRes.data?.slip_path ?? null;
  return {
    studentCount: linksRes.count ?? 0,
    lastTemplateId: lastRes.data?.template_id ?? null,
    pendingSlipUrl: slipPath ? fileUrl("slips", slipPath) : null,
  };
}
