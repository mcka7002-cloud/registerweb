import type { Me } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toStaffNotice, type StaffNotice } from "./shared";

/** D12 rows from `list_notices`: the caller's branches and the all-branch ones, newest first, with names. */
export async function listStaffNotices(): Promise<StaffNotice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_notices");
  if (error) {
    console.error("[listStaffNotices]", error);
    return [];
  }
  return (data ?? []).map(toStaffNotice);
}

/** Branches the D12b form offers: every branch for an admin, a manager's own branches otherwise. */
export async function listPostBranches(me: Me): Promise<{ id: string; name: string }[]> {
  if (me.role !== "admin" && me.branchIds.length === 0) return [];
  const supabase = await createClient();
  let query = supabase.from("branches").select("id, name").order("code");
  if (me.role !== "admin") query = query.in("id", me.branchIds);
  const { data, error } = await query;
  if (error) console.error("[listPostBranches]", error);
  return data ?? [];
}

export interface ParentNotice {
  id: string;
  /** null = posted for every branch ("ประกาศจากโรงเรียน"). */
  branchName: string | null;
  body: string;
  createdAt: string;
}

/**
 * M2d: the notices a parent sees for one student: that student's branch and the all-branch ones, newest first.
 * Which notices are live (not taken down, not past `show_until`) and whose they are is decided by the RLS policy
 * `notices_customer`.
 */
export async function listParentNotices(studentId: string): Promise<ParentNotice[]> {
  const supabase = await createClient();
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("branch_id, branches(name)")
    .eq("id", studentId)
    .maybeSingle();
  if (studentError) console.error("[listParentNotices] student", studentError);
  if (!student) return [];

  const { data, error } = await supabase
    .from("notices")
    .select("id, branch_id, body, created_at")
    .or(`branch_id.is.null,branch_id.eq.${student.branch_id}`)
    .order("created_at", { ascending: false })
    .order("id");
  if (error) {
    console.error("[listParentNotices]", error);
    return [];
  }
  const branchName = (student.branches as { name: string } | null)?.name ?? null;
  return (data ?? []).map((n) => ({
    id: n.id,
    branchName: n.branch_id ? branchName : null,
    body: n.body,
    createdAt: n.created_at,
  }));
}
