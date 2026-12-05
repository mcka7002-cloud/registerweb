import { getTranslations } from "next-intl/server";
import { Info, User } from "lucide-react";
import { FocusHeader } from "@/components/focus-header";
import { PhoneForm } from "@/features/contact/components/phone-form";
import { getMyGuardianRows } from "@/features/contact/queries";
import { requireRole } from "@/lib/auth";

/**
 * M10 · ข้อมูลติดต่อของฉัน (Figma 344:2414): the account's own numbers on its guardian rows (all rows hold the same
 * numbers), saved through `update_my_phones`. An account without a guardian row only reads that the branch edits them.
 */
export default async function ContactPage() {
  const me = await requireRole("customer");
  const t = await getTranslations("contact");
  const mine = await getMyGuardianRows(me.id);

  if (!mine) {
    return (
      <>
        <FocusHeader title={t("title")} backHref="/portal" />
        <p className="flex gap-3 rounded-md bg-muted px-4 py-3 text-meta text-muted-foreground">
          <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span className="grid gap-1">
            <span>{t("noGuardian")}</span>
            <span>{t("noteBranch")}</span>
          </span>
        </p>
      </>
    );
  }

  const names = new Intl.ListFormat("th", { type: "conjunction" }).format(mine.children);
  return (
    <>
      <FocusHeader title={t("title")} backHref="/portal" />
      <div className="mb-5 flex items-center gap-3 rounded-xl border bg-card p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden>
          <User className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-label font-semibold">{mine.name}</p>
          {mine.children.length > 0 ? <p className="text-meta text-muted-foreground">{t("guardianOf", { names })}</p> : null}
        </div>
      </div>
      <h2 className="text-card-title font-semibold">{t("phonesTitle")}</h2>
      <p className="mt-1 mb-4 text-meta text-muted-foreground">{t("phonesHint")}</p>
      <PhoneForm key={mine.phones.join(",")} phones={mine.phones} />
    </>
  );
}
