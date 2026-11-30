"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { Mascot } from "@/components/brand";
import { BeltIcon } from "@/features/belts/belt";
import { cn } from "@/lib/utils";

export interface RecentCheckin {
  id: string;
  name: string;
  beltRankId: number | null;
  /** "17:02" */
  at: string;
}

/**
 * Left panel of the kiosk (Figma K1 / K1c "Class panel"): title and date, the class being checked into,
 * "มาแล้ว / จองไว้" and the latest check-ins. Parts whose data the signed-in role cannot read are null and hidden.
 * `other` = a teacher picked a class that is not the current one (K1c): gold card plus the bar in `otherBar`.
 */
export function ClassPanel({
  dateLabel,
  timeLabel,
  branchName,
  teachers,
  counts,
  recent,
  other,
  otherBar,
  footer,
}: {
  dateLabel: string;
  timeLabel: string;
  branchName: string;
  teachers: string[] | null;
  counts: { attended: number; booked: number } | null;
  recent: RecentCheckin[];
  other: boolean;
  otherBar?: React.ReactNode;
  footer: React.ReactNode;
}) {
  const t = useTranslations("checkin");
  return (
    <aside className="flex w-full shrink-0 flex-col gap-7 overflow-y-auto bg-card px-8 py-10 md:h-full md:w-[380px]">
      <div className="flex items-center gap-3.5">
        <Mascot className="h-[58px] w-11 shrink-0 object-contain" />
        <div className="flex min-w-0 flex-col">
          <h1 className="text-2xl leading-[1.35] text-foreground">{t("title")}</h1>
          <p className="text-meta text-muted-foreground">{t("today", { date: dateLabel })}</p>
        </div>
      </div>

      <section
        className={cn(
          "flex flex-col gap-2.5 rounded-[18px] p-5",
          other ? "border-[1.5px] border-gold bg-gold-soft" : "bg-background",
        )}
      >
        <p className={cn("text-meta", other ? "font-semibold text-gold-foreground" : "text-muted-foreground")}>
          {other ? t("panel.chosenClass") : t("panel.currentClass")}
        </p>
        <p className="font-heading text-3xl leading-[1.35] text-foreground">{timeLabel}</p>
        <p className="flex items-center gap-2 text-label text-muted-foreground">
          <MapPin className="size-[18px] shrink-0" strokeWidth={2} absoluteStrokeWidth aria-hidden />
          {branchName}
        </p>
        {teachers && teachers.length > 0 ? (
          <p className="text-body text-muted-foreground">{t("panel.teachers", { names: teachers.join(", ") })}</p>
        ) : null}
      </section>

      {otherBar}

      {counts ? (
        <p className="flex items-baseline gap-2.5">
          <span className="font-heading text-[44px] leading-[1.35] text-foreground">
            {t("panel.count", { attended: counts.attended, booked: counts.booked })}
          </span>
          <span className="text-body text-muted-foreground">{t("panel.countLabel")}</span>
        </p>
      ) : null}

      {!other && recent.length > 0 ? (
        <section className="flex flex-col" aria-live="polite">
          <h2 className="font-sans text-meta font-normal text-muted-foreground">{t("panel.recent")}</h2>
          <ul>
            {recent.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                {r.beltRankId !== null ? <BeltIcon rankId={r.beltRankId} className="h-10 w-16" /> : null}
                <span className="min-w-0 flex-1 truncate text-xl font-medium text-foreground">{r.name}</span>
                <span className="shrink-0 text-lg text-muted-foreground tabular-nums">{r.at}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-1 pt-2">{footer}</div>
    </aside>
  );
}
