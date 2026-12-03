import { createClient } from "@/lib/supabase/server";

// POST only: a form submit from the top bar. 303 so the browser follows with GET.
export async function POST() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) console.error("[auth/signout] signOut failed", error);
  // Relative, so the browser stays on the address it is on: `request.url` is always `localhost` under `next dev`,
  // also on parent.localhost (the test panel's role addresses).
  return new Response(null, { status: 303, headers: { Location: "/login" } });
}
