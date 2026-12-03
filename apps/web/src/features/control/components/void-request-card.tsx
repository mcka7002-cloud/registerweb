import { getTranslations } from "next-intl/server";
import { Check, CircleAlert } from "lucide-react";
import { formatThaiDateTimeText } from "@/lib/utils";
import type { VoidInfo } from "../queries";

/**
 * "คำขอยกเลิก" card next to a receipt waiting for the ผู้ดูแลระบบ (Figma D6c): who asked and when, the reason,
 * whether packages from this receipt were already used for check-ins, and what approving does. Staff only. The admin who
 * asked reads that another admin has to approve (D6f).
 */
export async function VoidRequestCard({ info, used, ownRequest }: { info: VoidInfo; used: number; ownRequest: boolean }) {
  if (info.status !== "issued" || !info.requestedAt) return null;
  const [t, tRoles, tAudit] = await Promise.all([
    getTranslations("control.void"),
    getTranslations("roles"),
    getTranslations("control.audit"),
  ]);
  const name = info.requestedBy ?? tAudit("unknownUser");
  const when = formatThaiDateTimeText(info.requestedAt);

  return (
    <aside className="flex w-full flex-col gap-3.5 rounded-2xl border bg-card p-6 lg:w-auto lg:min-w-64 lg:flex-1 print:hidden">
      <h2 className="text-xl leading-[1.35]">{t("card")}</h2>
      <div className="grid gap-0.5">
        <p className="text-meta text-muted-foreground">{t("requestedBy")}</p>
        <p className="text-label">
          {info.requestedByRole
            ? t("requestedByValue", { name, role: tRoles(info.requestedByRole), when })
            : t("requestedByNoRole", { name, when })}
        </p>
      </div>
      {info.reason ? (
        <div className="grid gap-0.5">
          <p className="text-meta text-muted-foreground">{t("reason")}</p>
          <p className="text-label whitespace-pre-line">{info.reason}</p>
        </div>
      ) : null}
      {used > 0 ? (
        <p className="flex items-start gap-2 rounded-md bg-warning p-3 text-meta text-foreground">
          <CircleAlert className="mt-0.5 size-[18px] shrink-0 text-warning-foreground" aria-hidden />
          {t("inUse", { count: used })}
        </p>
      ) : ownRequest ? null : (
        <p className="flex items-start gap-2 rounded-md bg-success p-3 text-meta text-foreground">
          <Check className="mt-0.5 size-[18px] shrink-0 text-success-foreground" strokeWidth={2.5} aria-hidden />
          {t("notInUse")}
        </p>
      )}
      {ownRequest ? (
        <p className="flex items-start gap-2 rounded-md bg-muted p-3 text-meta text-muted-foreground">
          <CircleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          {t("ownRequest")}
        </p>
      ) : null}
      <p className="text-meta text-muted-foreground">{t("afterApprove")}</p>
    </aside>
  );
}
