import { createClient } from "@/lib/supabase/server";
import type { PhoneChange } from "./phone";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface MyGuardianRows {
  /** the name on the first row, as the school has it */
  name: string;
  /** nicknames (or first names) of the children these rows belong to */
  children: string[];
  /** the numbers of the first row; `update_my_phones` keeps every row the same */
  phones: string[];
}

/** M10: the guardian rows linked to this account (RLS: the parent's own students). Null = no row, the branch edits. */
export async function getMyGuardianRows(accountId: string): Promise<MyGuardianRows | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guardians")
    .select("full_name, phones, sort_order, students(nickname, first_name, code)")
    .eq("account_id", accountId);
  if (error) console.error("[getMyGuardianRows]", error.code);
  const rows = (data ?? [])
    .map((g) => ({ ...g, student: one(g.students) }))
    .sort((a, b) => (a.student?.code ?? "").localeCompare(b.student?.code ?? ""));
  if (rows.length === 0) return null;
  const children = [...new Set(rows.flatMap((g) => (g.student ? [g.student.nickname ?? g.student.first_name] : [])))];
  return { name: rows[0].full_name, children, phones: rows[0].phones };
}

export interface GuardianPhoneHistory {
  /** the guardian row's own account; null = no linked account */
  accountId: string | null;
  guardianName: string;
  /** newest first */
  changes: (PhoneChange & { id: string })[];
}

/** D3e: number changes of one guardian of one student (`guardian_phone_changes`, staff RLS), newest first. */
export async function getPhoneHistory(studentId: string, guardianId: string): Promise<GuardianPhoneHistory> {
  const supabase = await createClient();
  const [changes, guardian] = await Promise.all([
    supabase
      .from("guardian_phone_changes")
      .select("id, before, after, changed_by, changed_at")
      .eq("student_id", studentId)
      .eq("guardian_id", guardianId)
      .order("changed_at", { ascending: false }),
    supabase.from("guardians").select("account_id, full_name").eq("id", guardianId).maybeSingle(),
  ]);
  if (changes.error) console.error("[getPhoneHistory] changes", changes.error.code);
  if (guardian.error) console.error("[getPhoneHistory] guardian", guardian.error.code);
  return {
    accountId: guardian.data?.account_id ?? null,
    guardianName: guardian.data?.full_name ?? "",
    changes: changes.data ?? [],
  };
}
