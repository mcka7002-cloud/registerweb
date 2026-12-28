import { getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/status-pill";
import { ageGroupText } from "@/lib/class-label";
import { cn, formatThaiDate } from "@/lib/utils";
import type { DaySession, ScheduleRow } from "../queries";
import { DaySwitcher } from "./day-switcher";
import { SessionDialog } from "./session-dialog";

/**
 * A week of classes. Wide screens: one column per day and one row per start time, so the same hour lines up across the
 * week. Narrower ones: pick a day, then a list.
 */
export async function WeekCalendar({
  dates,
  sessions,
  schedules,
  off,
  today,
  now,
}: {
  dates: string[];
  sessions: DaySession[];
  schedules: ScheduleRow[];
  /** Holiday dates of this branch. */
  off: string[];
  today: string;
  /** "HH:MM" in Bangkok: classes that already started cannot be changed. */
  now: string;
}) {
  const [t, tc] = await Promise.all([getTranslations("admin.schedule"), getTranslations()]);
  const times = [...new Set(sessions.map((s) => s.starts_at.slice(0, 5)))].sort();
  const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
  const short = (date: string) => formatThaiDate(date, { weekday: "short" });

  function card(s: DaySession, withTime: boolean) {
    const past = s.class_date < today || (s.class_date === today && s.starts_at.slice(0, 5) <= now);
    const weekly = schedules.find((x) => x.id === s.schedule_id) ?? null;
    const time = `${s.starts_at.slice(0, 5)}–${s.ends_at.slice(0, 5)}`;
    const body = (
      <>
        {withTime ? <span className="text-label font-semibold tabular-nums">{time}</span> : null}
        <span className="text-label font-semibold">{tc(`classType.${s.class_type}`)}</span>
        <span className="text-help text-muted-foreground">{ageGroupText(tc, s.age_min, s.age_max)}</span>
        <span className="text-help tabular-nums">
          {s.capacity === null ? t("booked", { count: s.booked }) : t("bookedOf", { count: s.booked, capacity: s.capacity })}
          {s.trials > 0 ? ` · ${t("trial", { count: s.trials })}` : null}
        </span>
        {s.is_override ? <StatusPill tone="gold">{t("overridden")}</StatusPill> : null}
      </>
    );
    const box = cn(
      "flex w-full min-h-11 flex-col items-start gap-0.5 rounded-xl border bg-card p-3 text-left",
      s.is_override && "border-gold-foreground/40",
    );
    if (past) {
      return (
        <div key={s.id} className={cn(box, "opacity-55")}>
          {body}
        </div>
      );
    }
    return (
      <SessionDialog
        key={s.id}
        session={s}
        weekly={weekly}
        title={t("sessionTitle", { day: t(`days.${weekdayOf(s.class_date)}`), date: formatThaiDate(s.class_date) })}
        weeklyTitle={
          weekly ? t("weeklyOf", { day: t(`days.${weekly.weekday}`), time: `${weekly.starts_at.slice(0, 5)}–${weekly.ends_at.slice(0, 5)}` }) : null
        }
        trigger={
          <button type="button" className={cn(box, "hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none")}>
            {body}
          </button>
        }
      />
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto xl:block">
        <div className="grid min-w-[900px] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] gap-2">
          <span />
          {dates.map((d) => (
            <p key={d} className={cn("rounded-md py-1.5 text-center text-meta font-semibold", d === today && "bg-primary-soft text-primary-press")}>
              {short(d)} {Number(d.slice(8))}
              {off.includes(d) ? ` · ${t("holiday")}` : null}
            </p>
          ))}
          {times.map((time) => (
            <div key={time} className="contents">
              <p className="pt-3 text-meta font-semibold text-muted-foreground tabular-nums">{time}</p>
              {dates.map((d) => (
                <div key={d} className="flex flex-col gap-2">
                  {sessions.filter((s) => s.class_date === d && s.starts_at.startsWith(time)).map((s) => card(s, false))}
                </div>
              ))}
            </div>
          ))}
        </div>
        {times.length === 0 ? <p className="py-10 text-center text-label text-muted-foreground">{t("noClass")}</p> : null}
      </div>
      <div className="xl:hidden">
        <DaySwitcher
          key={dates[0]}
          label={t("dayPicker")}
          initial={dates.includes(today) ? today : dates[0]}
          days={dates.map((d) => {
            const list = sessions.filter((s) => s.class_date === d);
            return {
              key: d,
              weekday: short(d),
              day: String(Number(d.slice(8))),
              content:
                list.length === 0 ? (
                  <p className="py-8 text-center text-label text-muted-foreground">{t(off.includes(d) ? "holiday" : "noClass")}</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">{list.map((s) => card(s, true))}</div>
                ),
            };
          })}
        />
      </div>
    </>
  );
}
