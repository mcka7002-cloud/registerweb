"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunAction } from "@/features/admin/use-run-action";
import { sessionKind } from "@/lib/class-label";
import { formatThaiDate } from "@/lib/utils";
import { bookTrial } from "../actions";
import type { SessionSlot } from "../queries";
import { sessionDate, sessionTime } from "../shared";

/** D4 "นัดทดลองเรียน": day + class selects and the Primary button inline in the application (→ `book_trial`). */
export function TrialBookingInline({
  registrationId,
  branchName,
  sessions,
}: {
  registrationId: string;
  branchName: string;
  sessions: SessionSlot[];
}) {
  const t = useTranslations("trial.book");
  const tt = useTranslations("trial");
  const tc = useTranslations();
  const router = useRouter();
  const { pending, run } = useRunAction();
  const days = [...new Set(sessions.map((s) => s.class_date))];
  const [day, setDay] = useState(days[0] ?? "");
  const slots = sessions.filter((s) => s.class_date === day);
  const [picked, setPicked] = useState(slots[0]?.id ?? "");

  function pickDay(d: string) {
    setDay(d);
    setPicked(sessions.find((s) => s.class_date === d)?.id ?? "");
  }

  function submit() {
    const s = sessions.find((x) => x.id === picked);
    if (!s) return;
    run(
      () => bookTrial({ registration_id: registrationId, session_id: s.id }),
      () => {
        toast.success(t("success", { date: `${sessionDate(s.class_date)} ${sessionTime(s)}` }));
        router.refresh();
      },
    );
  }

  if (sessions.length === 0) {
    return <p className="rounded-md bg-muted p-4 text-label text-muted-foreground">{t("noSessions")}</p>;
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <Field label={t("day")} htmlFor={`trial-day-${registrationId}`} className="md:flex-1">
          <Select value={day} onValueChange={pickDay}>
            <SelectTrigger id={`trial-day-${registrationId}`} className="w-full">
              <SelectValue placeholder={t("pickDay")} />
            </SelectTrigger>
            <SelectContent>
              {days.map((d) => (
                <SelectItem key={d} value={d}>
                  {formatThaiDate(d, { weekday: "long", day: "numeric", month: "short", year: "numeric" })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("class")} htmlFor={`trial-class-${registrationId}`} className="md:flex-1">
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger id={`trial-class-${registrationId}`} className="w-full">
              <SelectValue placeholder={t("pickClass")} />
            </SelectTrigger>
            <SelectContent>
              {slots.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {tt("classTime", { time: sessionTime(s) })} · {sessionKind(tc, s)} · {branchName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button size="lg" disabled={pending || !picked} onClick={submit}>
          {pending ? t("saving") : t("inlineTitle")}
        </Button>
      </div>
      <p className="text-meta text-success-foreground">{t("onlyUpcoming")}</p>
      <p className="text-meta text-muted-foreground">{t("parentSees")}</p>
    </div>
  );
}
