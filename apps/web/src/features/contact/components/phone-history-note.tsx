import { getTranslations } from "next-intl/server";
import { bkkParts } from "@/features/injury/format";
import { formatThaiDate } from "@/lib/utils";
import { addedPhones, formatPhone, latestOwnChange } from "../phone";
import { getPhoneHistory } from "../queries";
import { PhoneHistoryDialog, type PhoneHistoryRow } from "./phone-history-dialog";

/**
 * D3e, under a guardian's numbers (Figma 344:2699): "ผู้ปกครองเพิ่มเบอร์ <เบอร์ใหม่> เอง เมื่อ <วันที่>" for the newest change
 * the guardian's own account made ("ผู้ปกครองแก้เบอร์เอง เมื่อ …" when nothing was added), and "ดูประวัติ" with every change.
 * Read from `guardian_phone_changes` through staff RLS. Nothing when the numbers were never changed this way.
 */
export async function PhoneHistoryNote({ studentId, guardianId }: { studentId: string; guardianId: string }) {
  const { accountId, guardianName, changes } = await getPhoneHistory(studentId, guardianId);
  if (changes.length === 0) return null;
  const t = await getTranslations("contact");
  const list = (phones: string[]) => (phones.length > 0 ? phones.map(formatPhone).join(", ") : t("history.none"));
  const own = latestOwnChange(changes, accountId);
  const added = own ? addedPhones(own.before, own.after) : [];
  const date = own ? formatThaiDate(bkkParts(own.changed_at).date) : "";
  const rows: PhoneHistoryRow[] = changes.map((c) => {
    const at = bkkParts(c.changed_at);
    return {
      id: c.id,
      when: t("history.when", { date: formatThaiDate(at.date), time: at.time }),
      by: c.changed_by === accountId ? t("history.byParent") : t("history.byOther"),
      before: list(c.before),
      after: list(c.after),
    };
  });

  return (
    <p className="text-meta text-muted-foreground">
      {own ? (
        <>
          {added.length > 0 ? t("note.added", { phones: list(added), date }) : t("note.changed", { date })}
          {" · "}
        </>
      ) : null}
      <PhoneHistoryDialog guardianName={guardianName} rows={rows} />
    </p>
  );
}
