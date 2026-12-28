import { callRpc } from "@/lib/rpc";
import { createClient } from "@/lib/supabase/server";

export interface MakeupRight {
  id: string;
  booking_id: string;
  package_id: string;
  source: "leave" | "closure" | "exam_day" | "staff";
  reason: string | null;
  granted_by: string | null;
  class_date: string;
  starts_at: string;
  deadline: string;
  used_date: string | null;
  state: "open" | "used" | "expired";
}

/** The student's make-up rights, newest first (`makeup_list` checks that the caller may see the student). */
export async function listRights(studentId: string): Promise<MakeupRight[]> {
  const res = await callRpc<MakeupRight[]>("makeup_list", { p_student: studentId });
  return res.ok ? res.data : [];
}

export interface LostClass {
  id: string;
  status: string;
  class_date: string;
  starts_at: string;
  ends_at: string;
}

/** The last classes that cost a session (missed, or leave without a right), which staff may still turn into a right. */
export async function listLostClasses(studentId: string): Promise<LostClass[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("id, status, is_makeup, class_sessions!inner(class_date, starts_at, ends_at)")
    .eq("student_id", studentId)
    .eq("forfeited", true)
    .eq("is_makeup", false)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) console.error("[listLostClasses]", error);
  return (data ?? [])
    .flatMap((b) => {
      const s = Array.isArray(b.class_sessions) ? b.class_sessions[0] : b.class_sessions;
      return s ? [{ id: b.id, status: b.status, ...s }] : [];
    })
    .sort((a, b) => (b.class_date + b.starts_at).localeCompare(a.class_date + a.starts_at))
    .slice(0, 3);
}
