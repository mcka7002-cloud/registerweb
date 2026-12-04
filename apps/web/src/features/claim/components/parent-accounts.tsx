import { getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/status-pill";
import { LinkParentDialog } from "@/features/import/components/link-parent-dialog";
import type { LinkedAccount } from "@/features/students/detail-queries";
import { getStudentBranch } from "../queries";
import { OpenQrDialog } from "./open-qr-dialog";
import { UnlinkDialog } from "./unlink-dialog";

/** `open_student_claim` and `link_parent` refuse a third account. */
const MAX_ACCOUNTS = 2;

/** Student page (D3), card "ผู้ปกครอง": the parent accounts linked to the student, the QR for a new one, and unlinking (#92). */
export async function ParentAccounts({
  studentId,
  studentName,
  accounts,
}: {
  studentId: string;
  studentName: string;
  accounts: LinkedAccount[];
}) {
  const [t, branch] = await Promise.all([getTranslations("claim.accounts"), getStudentBranch(studentId)]);
  const full = accounts.length >= MAX_ACCOUNTS;
  return (
    <div className="grid gap-3 border-t pt-3">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 font-sans text-meta font-semibold text-muted-foreground">{t("title")}</h3>
        {accounts.length === 0 ? <StatusPill tone="warn">{t("none")}</StatusPill> : null}
      </div>
      {accounts.length > 0 ? (
        <ul className="grid gap-2">
          {accounts.map((a) => (
            <li key={a.id}>
              <p className="text-label font-medium break-words">{a.name || a.email}</p>
              {a.name && a.email ? <p className="text-meta break-all text-muted-foreground">{a.email}</p> : null}
              <UnlinkDialog studentId={studentId} accountId={a.id} accountName={a.name || (a.email ?? "")} />
            </li>
          ))}
        </ul>
      ) : null}
      {full ? (
        <p className="text-meta text-muted-foreground">{t("full", { count: MAX_ACCOUNTS })}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {branch ? (
            <OpenQrDialog
              studentId={studentId}
              studentName={studentName}
              branch={branch}
              knownAccounts={accounts.map((a) => a.id)}
            />
          ) : null}
          <LinkParentDialog studentId={studentId} />
        </div>
      )}
    </div>
  );
}
