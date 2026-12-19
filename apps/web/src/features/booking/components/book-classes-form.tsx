"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { Button } from "@/components/ui/button";
import { sessionKind } from "@/lib/class-label";
import { errorKey } from "@/lib/utils";
import { portalBookSessions } from "../actions";
import type { BookableSessions } from "../queries";
import { ClassPicker } from "./class-picker";
import { BarSummary } from "./portal-parts";

/**
 * M9c (Figma 344:2324, calendar since MVP3b.4): classes from `bookable_sessions` on a month calendar; booked ones show
 * "จองแล้ว" and have no cancel button (answer 142). The parent picks classes, several a day or repeating weekly, and
 * "จอง N ครั้ง" books them with `portal_book_sessions`, which checks every rule; the page then reloads the counts.
 */
export function BookClassesForm({
  packageId,
  data,
  today,
  weeklyLimit,
  holidays,
  children,
}: {
  packageId: string;
  data: BookableSessions;
  today: string;
  weeklyLimit: number | null;
  holidays: string[];
  /** notes between the picker and the bottom bar (last day, no cancel) */
  children?: React.ReactNode;
}) {
  const t = useTranslations("booking.single");
  const tc = useTranslations();
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const slots = data.sessions.map((s) => ({ ...s, kind: sessionKind(tc, s) }));
  const booked = [...data.earlier, ...data.sessions.filter((s) => s.mine)].map((s) => ({ ...s, class_session_id: s.id, counts: true }));

  function submit() {
    if (picked.length === 0) return;
    startTransition(async () => {
      const res = await portalBookSessions({ package_id: packageId, session_ids: picked });
      if (!res.ok) {
        toast.error(tc(errorKey(res.code)));
        return;
      }
      if (res.data.booked > 0) toast.success(t("done", { count: res.data.booked }));
      if (res.data.stopped_by) toast.error(tc(errorKey(res.data.stopped_by)));
      setPicked([]);
      router.refresh();
    });
  }

  return (
    <>
      <ClassPicker
        today={today}
        slots={slots}
        booked={booked}
        left={data.left === null ? null : Math.max(0, data.left)}
        weeklyLimit={weeklyLimit}
        bookedCount={data.booked}
        holidays={holidays}
        picked={picked}
        onChange={setPicked}
      />
      {children}
      <StickyActionBar summary={<BarSummary label={t("picked")} value={t("pickedCount", { count: picked.length })} />}>
        <Button size="lg" disabled={pending || picked.length === 0} onClick={submit}>
          {t("submit", { count: picked.length })}
        </Button>
      </StickyActionBar>
    </>
  );
}
