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

/** Branches the D12b form offers: every branch for an admin, a teacher's own branches otherwise. */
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
  important: boolean;
  createdAt: string;
}

const PARENT_COLS = "id, body, important, created_at, branches(name)";
type ParentRow = { id: string; body: string; important: boolean; created_at: string; branches: unknown };

const toParentNotice = (n: ParentRow): ParentNotice => ({
  id: n.id,
  branchName: (n.branches as { name: string } | null)?.name ?? null,
  body: n.body,
  important: n.important,
  createdAt: n.created_at,
});

/*
 * Which notices are live (not taken down, not past `show_until`) and whose they are is decided by the RLS policy
 * `notices_customer`: the branches of the parent's children and the all-branch ones.
 */

/**
 * Parent home (M2d): the important notice of the selected student's branch or of every branch. The database allows one
 * at a time for the same parents, so this is one card or none.
 */
export async function listImportantNotices(studentId: string): Promise<ParentNotice[]> {
  const supabase = await createClient();
  const { data: student, error: studentError } = await supabase.from("students").select("branch_id").eq("id", studentId).maybeSingle();
  if (studentError) console.error("[listImportantNotices] student", studentError);
  if (!student) return [];

  const { data, error } = await supabase
    .from("notices")
    .select(PARENT_COLS)
    .eq("important", true)
    .or(`branch_id.is.null,branch_id.eq.${student.branch_id}`)
    .order("created_at", { ascending: false })
    .order("id");
  if (error) {
    console.error("[listImportantNotices]", error);
    return [];
  }
  return (data ?? []).map(toParentNotice);
}

/** The "แจ้งเตือน" tab: every live notice for any of the parent's children, important ones first, then newest first. */
export async function listParentNotices(): Promise<ParentNotice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notices")
    .select(PARENT_COLS)
    .order("important", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id");
  if (error) {
    console.error("[listParentNotices]", error);
    return [];
  }
  return (data ?? []).map(toParentNotice);
}
