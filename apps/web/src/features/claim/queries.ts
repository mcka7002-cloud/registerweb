import { createClient } from "@/lib/supabase/server";

export interface BeltOption {
  id: number;
  name: string;
}

export async function listBelts(): Promise<BeltOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("belt_ranks").select("id, name_th").order("id");
  if (error) console.error("[listBelts]", error);
  return (data ?? []).map((b) => ({ id: b.id, name: b.name_th }));
}

export async function getBeltName(id: number): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("belt_ranks").select("name_th").eq("id", id).maybeSingle();
  if (error) console.error("[getBeltName]", error);
  return data?.name_th ?? null;
}

/** The branch whose check-in iPad shows the student's QR. */
export async function getStudentBranch(studentId: string): Promise<{ id: string; name: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("students").select("branches(id, name)").eq("id", studentId).maybeSingle();
  if (error) console.error("[getStudentBranch]", error);
  return data?.branches ?? null;
}
