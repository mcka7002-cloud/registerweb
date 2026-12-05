import { createClient } from "@/lib/supabase/server";

/**
 * Which of these packages must wait for an older one of the same class type (`package_blocked_by` for that day). Only
 * packages that have not started can wait, so pass those; one question per package.
 */
export async function waitingPackageIds(packageIds: string[], today: string): Promise<Set<string>> {
  if (packageIds.length === 0) return new Set();
  const supabase = await createClient();
  const answers = await Promise.all(
    packageIds.map(async (id) => {
      const { data, error } = await supabase.rpc("package_blocked_by", { p_package: id, p_date: today });
      if (error) console.error("[waitingPackageIds]", error);
      return data ? id : null;
    }),
  );
  return new Set(answers.filter((id): id is string => id !== null));
}
