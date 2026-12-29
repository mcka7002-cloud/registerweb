import { getTranslations } from "next-intl/server";
import { sessionKind, timeRange } from "@/lib/class-label";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";
import type { ClassNotice, ClassSnapshot } from "../queries";
import { NoticeCard } from "./notice-card";

/** "คลาสของลูกเปลี่ยน" cards at the top of the parent's แจ้งเตือน tab. */
export async function ClassNotices({ notices }: { notices: ClassNotice[] }) {
  if (notices.length === 0) return null;
  const [t, tc] = await Promise.all([getTranslations("notices.classNotice"), getTranslations()]);
  const values = (s: ClassSnapshot) => ({ time: timeRange(tc, s.starts_at, s.ends_at), kind: sessionKind(tc, s) });

  const text = (n: ClassNotice) => {
    if (n.kind === "holiday") {
      const holiday = {
        name: n.name ? ` ${n.name}` : "",
        dates: n.dates.map((d) => formatThaiDate(d, { day: "numeric", month: "short" })).join(", "),
        count: n.count,
      };
      // Notices written before make-up rights existed have no `rights`: the bookings went back to the package.
      if (!n.rights) return t("holiday", holiday);
      const body = t("holiday_rights", { ...holiday, rights: n.rights });
      return n.rights < n.count ? `${body}\n${t("holiday_rest")}` : body;
    }
    if (n.kind === "holiday_removed") {
      const key = n.restored ? "holiday_restored" : n.right ? (`holiday_right_${n.right}` as const) : "holiday_not_restored";
      return t(key, { date: formatThaiDate(n.classDate) });
    }
    const before = values(n.from);
    return t(n.kind, {
      day: tc(`weekday.${new Date(`${n.classDate}T00:00:00Z`).getUTCDay()}`),
      date: formatThaiDate(n.classDate),
      ...values(n.to),
      oldTime: before.time,
      oldKind: before.kind,
    });
  };

  return (
    <ul aria-label={t("label")} className="grid gap-3">
      {notices.map((n) => (
        <li key={n.id}>
          <NoticeCard
            from={n.studentName ? t("from", { name: n.studentName }) : t("fromTrial")}
            body={text(n)}
            date={formatThaiDate(todayInBangkok(new Date(n.createdAt)))}
          />
        </li>
      ))}
    </ul>
  );
}
