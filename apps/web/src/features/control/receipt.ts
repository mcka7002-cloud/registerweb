import type { ClassType } from "@registerweb/domain";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

type PaymentMethod = Database["public"]["Enums"]["payment_method"];

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface ReceiptPayment {
  /** payments.method for staff; orders.pay_method otherwise (parents cannot read payments). */
  method: PaymentMethod | null;
  withSlip: boolean;
  /** Who confirmed the money (staff only: names resolve through profiles RLS). */
  receivedBy: string | null;
  confirmedAt: string | null;
}

/** Payment lines at the bottom of the receipt (D6 "วิธีชำระเงิน" / "รับเงินโดย"). */
export async function getReceiptPayment(orderId: string): Promise<ReceiptPayment> {
  const supabase = await createClient();
  const [orderRes, paymentRes] = await Promise.all([
    supabase.from("orders").select("pay_method, slip_path, reviewed_at").eq("id", orderId).maybeSingle(),
    supabase.from("payments").select("method, paid_at, received_by").eq("order_id", orderId).order("paid_at").limit(1),
  ]);
  if (orderRes.error) console.error("[getReceiptPayment] orders", orderRes.error);
  if (paymentRes.error) console.error("[getReceiptPayment] payments", paymentRes.error);
  const order = orderRes.data;
  const payment = paymentRes.data?.[0] ?? null;

  let receivedBy: string | null = null;
  if (payment?.received_by) {
    const { data } = await supabase.from("profiles").select("full_name").eq("id", payment.received_by).maybeSingle();
    receivedBy = data?.full_name ?? null;
  }
  return {
    method: payment?.method ?? order?.pay_method ?? null,
    withSlip: !!order?.slip_path,
    receivedBy,
    confirmedAt: payment?.paid_at ?? order?.reviewed_at ?? null,
  };
}

export interface ReceiptItemPackage {
  sessions: number | null;
  days: number;
  classTypes: ClassType[];
  startsOn: string | null;
  expiresOn: string | null;
}

export interface ReceiptPackages {
  /** Package snapshot per order item id, to print "แพ็กเกจ 8 ครั้ง / 30 วัน (start – end)". */
  byItem: Map<string, ReceiptItemPackage>;
  /** Check-ins already made with packages from this receipt (sessions used or active attendances). */
  used: number;
}

/** Packages sold on a receipt and how much they are used (shown to staff before a void is approved). */
export async function getReceiptPackages(orderId: string): Promise<ReceiptPackages> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_items")
    .select("id, student_packages(sessions_total, sessions_used, duration_days, class_types, starts_on, expires_on, attendances(voided_at))")
    .eq("order_id", orderId);
  if (error) console.error("[getReceiptPackages]", error);
  const byItem = new Map<string, ReceiptItemPackage>();
  let sessionsUsed = 0;
  let activeCheckins = 0;
  for (const item of data ?? []) {
    const packages = Array.isArray(item.student_packages) ? item.student_packages : [item.student_packages].filter(Boolean);
    const first = one(packages);
    if (first) {
      byItem.set(item.id, {
        sessions: first.sessions_total,
        days: first.duration_days,
        classTypes: first.class_types,
        startsOn: first.starts_on,
        expiresOn: first.expires_on,
      });
    }
    for (const p of packages) {
      if (!p) continue;
      sessionsUsed += p.sessions_used ?? 0;
      activeCheckins += (p.attendances ?? []).filter((a) => a.voided_at === null).length;
    }
  }
  return { byItem, used: Math.max(sessionsUsed, activeCheckins) };
}
