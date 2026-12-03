import { createAnonClient } from "@/lib/supabase/anon";

export const dynamic = "force-dynamic";

async function healthy(): Promise<boolean> {
  try {
    const supabase = createAnonClient(5000);
    const { data, error } = await supabase.rpc("app_health");
    if (error) console.error("[health] check failed", error);
    return !error && typeof data === "object" && data !== null && !Array.isArray(data) && data.ok === true;
  } catch (err) {
    console.error("[health] check threw", err);
    return false;
  }
}

/**
 * GET /api/health: 200 when the app and the nightly job work, 503 when they do not (S-010). Public, so it says only
 * yes or no; the numbers behind it stay in the database. The "Prod health check" workflow reads it.
 */
export async function GET(): Promise<Response> {
  const ok = await healthy();
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
