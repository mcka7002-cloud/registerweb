import { createClient } from "@/lib/supabase/server";
import { toFollowUpRow, type FollowUpRow } from "./shared";

/**
 * D11 rows from `follow_up_list` (the rules and the branch check live in SQL): `branchId` null = every branch the
 * caller works at. Longest first, as the database sorts them.
 */
export async function listFollowUp(branchId: string | null): Promise<FollowUpRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("follow_up_list", branchId ? { p_branch: branchId } : {});
  if (error) {
    console.error("[listFollowUp]", error);
    return [];
  }
  return (data ?? []).map(toFollowUpRow).filter((r): r is FollowUpRow => r !== null);
}

/** Every branch, for the admin's branch filter. */
export async function listBranchOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").select("id, name").order("code");
  if (error) console.error("[listBranchOptions]", error);
  return data ?? [];
}
