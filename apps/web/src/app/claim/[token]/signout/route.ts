import { claimPath, isClaimToken } from "@/features/claim/details";
import { createClient } from "@/lib/supabase/server";

/**
 * "เปลี่ยนบัญชี" on the claim page: signs out and opens the same link again. The middleware then remembers it, so the next
 * account to sign in comes back here (a sign-out through /auth/signout would end on /portal, and the parent had to scan again).
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error("[claim/signout] signOut failed", error);
  // Relative for the same reason as /auth/signout: the browser stays on the address it is on.
  return new Response(null, { status: 303, headers: { Location: isClaimToken(token) ? claimPath(token) : "/login" } });
}
