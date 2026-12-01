import { createClient } from "@/lib/supabase/server";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface RecentCheckin {
  id: string;
  method: "scan" | "manual";
  recordedAt: string;
  recordedBy: string | null;
}

export interface LinkedAccount {
  id: string;
  name: string;
  email: string | null;
}

export interface StudentExtras {
  /** students.created_at, for "เริ่มเรียน" */
  createdAt: string | null;
  publishConsent: boolean;
  /** student_packages.order_item_id → receipt document id (issued or void) */
  receipts: Record<string, string>;
  checkins: RecentCheckin[];
  accounts: LinkedAccount[];
}

/**
 * What the D3 student page shows beyond getStudent/listStudentPackages: start date, photo consent, receipt per
 * package, last check-ins and the parent accounts linked to the student. RLS keeps every read to staff of the branch.
 */
export async function getStudentExtras(studentId: string, orderItemIds: string[]): Promise<StudentExtras> {
  const supabase = await createClient();
  const [studentRes, itemsRes, attRes, accountsRes] = await Promise.all([
    supabase.from("students").select("created_at, publish_consent").eq("id", studentId).maybeSingle(),
    orderItemIds.length > 0
      ? supabase.from("order_items").select("id, orders(documents(id))").in("id", orderItemIds)
      : Promise.resolve({ data: [] as { id: string; orders: unknown }[], error: null }),
    supabase
      .from("attendances")
      .select("id, method, recorded_at, recorder:profiles!attendances_recorded_by_fkey(full_name)")
      .eq("student_id", studentId)
      .is("voided_at", null)
      .order("recorded_at", { ascending: false })
      .limit(5),
    supabase.from("student_accounts").select("account_id, profiles(full_name, email)").eq("student_id", studentId),
  ]);
  if (studentRes.error) console.error("[getStudentExtras] student", studentRes.error);
  if (itemsRes.error) console.error("[getStudentExtras] receipts", itemsRes.error);
  if (attRes.error) console.error("[getStudentExtras] attendances", attRes.error);
  if (accountsRes.error) console.error("[getStudentExtras] accounts", accountsRes.error);

  const receipts: Record<string, string> = {};
  for (const i of (itemsRes.data ?? []) as { id: string; orders: unknown }[]) {
    const order = one(i.orders as { documents: { id: string } | { id: string }[] | null } | null);
    const doc = one(order?.documents);
    if (doc) receipts[i.id] = doc.id;
  }

  return {
    createdAt: studentRes.data?.created_at ?? null,
    publishConsent: studentRes.data?.publish_consent ?? false,
    receipts,
    checkins: (attRes.data ?? []).map((a) => ({
      id: a.id,
      method: a.method,
      recordedAt: a.recorded_at,
      recordedBy: one(a.recorder)?.full_name ?? null,
    })),
    accounts: (accountsRes.data ?? []).map((a) => {
      const p = one(a.profiles);
      return { id: a.account_id, name: p?.full_name ?? "", email: p?.email ?? null };
    }),
  };
}
