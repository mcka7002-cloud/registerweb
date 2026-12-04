import { getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/status-pill";
import { LinkParentDialog } from "@/features/import/components/link-parent-dialog";
import type { LinkedAccount } from "@/features/students/detail-queries";

/** Student page (D3), card "ผู้ปกครอง": the parent accounts linked to the student. WS-A adds the QR and unlinking (#92). */
export async function ParentAccounts({ studentId, accounts }: { studentId: string; studentName: string; accounts: LinkedAccount[] }) {
  const t = await getTranslations("students");
  return (
    <div className="grid gap-2 border-t pt-3">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-meta font-semibold text-muted-foreground">{t("detail.accounts")}</p>
        {accounts.length === 0 ? <StatusPill tone="warn">{t("detail.accountNone")}</StatusPill> : null}
      </div>
      {accounts.map((a) => (
        <div key={a.id}>
          <p className="text-label font-medium">{a.name || a.email}</p>
          <p className="text-meta text-success-foreground">{t("detail.accountLinked")}</p>
        </div>
      ))}
      <div>
        <LinkParentDialog studentId={studentId} />
      </div>
    </div>
  );
}
