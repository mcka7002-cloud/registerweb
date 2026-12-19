import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe, homePathFor } from "@/lib/auth";
import { CLAIM_COOKIE, CLAIM_PATH } from "@/lib/supabase/middleware";

// หน้าแรก: ส่งไปหน้าของแต่ละ role (ไม่มีโปรไฟล์ → /login) · เพิ่งเข้าสู่ระบบจาก QR ของโรงเรียน → กลับไปหน้าเชื่อมกับลูก
export default async function Home() {
  const me = await getMe();
  if (!me) redirect("/login");
  const claim = (await cookies()).get(CLAIM_COOKIE)?.value;
  redirect(claim && CLAIM_PATH.test(claim) ? claim : homePathFor(me.role));
}
