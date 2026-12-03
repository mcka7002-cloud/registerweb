import { createAnonClient } from "@/lib/supabase/anon";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** A route or function name without anything that points at a person: no query string, no hash, no ids. */
export function cleanPlace(place: string): string {
  return place.replace(/[?#].*$/s, "").replace(UUID, ":id");
}

/**
 * Writes one row to `app_errors`, which `/api/health` counts. Never throws: a failed report must not hide the error
 * it reports. Uses a plain client with the anon key because `cookies()` does not exist in `onRequestError`, and never
 * `callRpc`, which reports here itself. Callers await it: Workers can cancel a promise nobody waits for.
 */
export async function reportError(place: string, code: string, digest?: string): Promise<void> {
  try {
    const supabase = createAnonClient(3000);
    const { error } = await supabase.rpc("log_app_error", {
      p_place: cleanPlace(place),
      p_code: code,
      p_digest: digest ?? "",
    });
    if (error) console.error("[reportError] failed", error);
  } catch (err) {
    console.error("[reportError] threw", err);
  }
}
