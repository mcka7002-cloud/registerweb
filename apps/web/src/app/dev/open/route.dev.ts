import type { NextRequest } from "next/server";
import { devToolsEnabled } from "@/features/devtools/enabled";
import { pageFor } from "@/features/devtools/pages";
import { DEV_USERS } from "@/features/devtools/roles";
import { createClient } from "@/lib/supabase/server";

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/**
 * `http://teacher.localhost:3000/dev/open?as=teacher&step=mvp1-7`: signs this address in as the test user (unless it
 * already is) and opens the page. The redirect is relative, so the browser stays on the role's own address.
 */
export async function GET(request: NextRequest) {
  if (!devToolsEnabled()) return text("Not found", 404);

  const params = request.nextUrl.searchParams;
  const user = DEV_USERS.find((u) => u.key === params.get("as"));
  // Signing in on any other host would replace that host's session.
  if (!user || request.headers.get("host")?.split(":")[0] !== `${user.key}.localhost`) return text("Bad request", 400);

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (user.email === null) {
    if (data.user) await supabase.auth.signOut({ scope: "local" });
  } else if (data.user?.email !== user.email) {
    const password = process.env.DEV_LOGIN_PASSWORD;
    if (!password) {
      return text("ยังไม่ได้ตั้ง DEV_LOGIN_PASSWORD ใน apps/web/.env.local (ดูรหัสที่หัวไฟล์ packages/db/supabase/seed.sql) แล้วเปิด dev server ใหม่", 500);
    }
    const { error } = await supabase.auth.signInWithPassword({ email: user.email, password });
    if (error) {
      console.error(`[dev/open] sign-in as ${user.key} failed`, error.message);
      return text(`เข้าสู่ระบบเป็น ${user.email} ไม่ได้: ${error.message}`, 500);
    }
  }

  const location = pageFor({ step: params.get("step"), page: params.get("page"), student: params.get("student") });
  return new Response(null, { status: 303, headers: { Location: location } });
}
