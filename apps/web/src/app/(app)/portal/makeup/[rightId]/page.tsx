import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { FocusHeader } from "@/components/focus-header";
import { makeupOptions } from "@/features/makeup/actions";
import { ParentPicker } from "@/features/makeup/components/parent-picker";
import { shortDay } from "@/features/makeup/dates";
import { listRights } from "@/features/makeup/queries";
import { requireRole } from "@/lib/auth";
import { errorKey, formatThaiDate } from "@/lib/utils";

/** "เลือกคลาสชดเชย" (answers 29, 72, 75): `?s=` is the student, the list comes from `makeup_options`. */
export default async function MakeupPage({
  params,
  searchParams,
}: {
  params: Promise<{ rightId: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  await requireRole("customer");
  const [{ rightId }, { s }, t, tc] = await Promise.all([params, searchParams, getTranslations("makeup"), getTranslations()]);
  if (!z.guid().safeParse(rightId).success || !z.guid().safeParse(s).success) notFound();
  const right = (await listRights(s!)).find((r) => r.id === rightId);
  if (!right) notFound();
  const home = `/portal?s=${s}`;
  const res = await makeupOptions(rightId);

  return (
    <>
      <FocusHeader title={t("choose")} backHref={home} />
      <div className="flex flex-col gap-4">
        <div className="grid gap-1">
          <p className="text-label font-medium">
            {t(`source.${right.source}`, { date: shortDay(right.class_date) })} · {t("until", { date: formatThaiDate(right.deadline) })}
          </p>
          <p className="text-meta text-muted-foreground">{t("chooseHint")}</p>
        </div>
        {res.ok ? (
          <ParentPicker rightId={rightId} options={res.data} backHref={home} />
        ) : (
          <p className="text-label">{tc(errorKey(res.code))}</p>
        )}
      </div>
    </>
  );
}
