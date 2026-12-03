import { countOpenRegistrations } from "@/features/students/queries";
import type { Me } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Slips waiting for review in the caller's branches (RLS scopes), for the sidebar badge. */
export async function countPendingPayments(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending_review");
  if (error) console.error("[countPendingPayments]", error);
  return count ?? 0;
}

/** Names of the caller's branches, for "ครู · สาขาหลัก" under the name in the phone app bar. */
export async function listMyBranchNames(me: Me): Promise<string[]> {
  if (me.branchIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").select("name").in("id", me.branchIds).order("name");
  if (error) console.error("[listMyBranchNames]", error);
  return (data ?? []).map((b) => b.name);
}

export interface ShellData {
  counts: { registrations: number; payments: number };
  branchNames: string[];
}

/** Everything the staff shell shows besides the user: sidebar badge counts and branch names. */
export async function loadStaffShell(me: Me): Promise<ShellData> {
  const [registrations, payments, branchNames] = await Promise.all([
    countOpenRegistrations(),
    countPendingPayments(),
    listMyBranchNames(me),
  ]);
  return { counts: { registrations, payments }, branchNames };
}
