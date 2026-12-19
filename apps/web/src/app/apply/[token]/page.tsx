import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { QrCode, UserX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { isClaimToken } from "@/features/claim/details";
import { RegistrationForm } from "@/features/register/components/registration-form";
import { homePathFor, requireRole } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "same-origin" };

interface InviteInfo {
  first_name: string;
  last_name: string;
  branch_id: string;
  branch: string;
}

/**
 * The application of an existing student, opened from the QR of the kiosk (docs/kiosk-old-student/contracts.md). Signed-out
 * visitors go through /login and come back here (middleware).
 */
export default async function ApplyPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, me, t] = await Promise.all([params, requireRole(), getTranslations("kioskStudents.apply")]);

  const shell = (children: React.ReactNode) => (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-5 pt-4">{children}</main>
  );

  if (me.role !== "customer") {
    return shell(
      <>
        <EmptyState icon={UserX} title={t("staffTitle")} description={t("staffBody", { email: me.email })} />
        <SignOutButton />
        <Button asChild variant="outline" size="lg">
          <Link href={homePathFor(me.role)}>{t("home")}</Link>
        </Button>
      </>,
    );
  }

  const res = isClaimToken(token) ? await callRpc<InviteInfo>("kiosk_student_info", { p_token: token }) : null;
  if (!res || !res.ok) {
    const unavailable = res && res.code !== "INVITE_INVALID";
    return shell(
      <>
        <EmptyState
          icon={QrCode}
          title={t(unavailable ? "failedTitle" : "invalidTitle")}
          description={t(unavailable ? "failedBody" : "invalidBody")}
        />
        <Button asChild variant="outline" size="lg">
          <Link href="/portal">{t("home")}</Link>
        </Button>
      </>,
    );
  }

  const info = res.data;
  return shell(
    <>
      <PageHeader title={t("title")} description={t("lead", { name: info.first_name })} className="mb-0" />
      <RegistrationForm
        branches={[]}
        invite={{ token, firstName: info.first_name, lastName: info.last_name, branch: { id: info.branch_id, name: info.branch } }}
      />
    </>,
  );
}
