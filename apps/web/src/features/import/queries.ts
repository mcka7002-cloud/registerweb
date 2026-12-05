import type { ClassType } from "@registerweb/domain";
import { createClient } from "@/lib/supabase/server";

/** A package a branch can sell, as a carried-over package: the import and `add_old_student` know it by its stored `name`. */
export interface CarryPackage {
  id: string;
  name: string;
  class_types: ClassType[];
  /** null = unlimited */
  sessions: number | null;
  days: number;
}

export async function listCarryPackages(branchId: string): Promise<CarryPackage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("branch_templates", { p_branch: branchId });
  if (error) console.error("[listCarryPackages]", error);
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, class_types: p.class_types, sessions: p.sessions, days: p.duration_days }));
}
