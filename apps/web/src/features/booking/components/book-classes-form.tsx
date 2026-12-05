"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { formatClassDay } from "@/features/portal/format";
import { sessionKind, timeRange } from "@/lib/class-label";
import { cn, errorKey } from "@/lib/utils";
import { portalBookSessions } from "../actions";
import type { BookableSessions } from "../queries";
import { BarSummary, TickBox } from "./portal-parts";

/**
 * M9c list (Figma 344:2324): classes from `bookable_sessions`; booked ones are grey with "จองแล้ว" and have no cancel
 * button (answer 142). The parent ticks classes and "จอง N ครั้ง" books them with `portal_book_session`, which checks
 * every rule; the page then reloads the counts. A full class is only marked: the database decides.
 */
export function BookClassesForm({
  packageId,
  data,
  children,
}: {
  packageId: string;
  data: BookableSessions;
  /** notes between the list and the bottom bar (last day, no cancel) */
  children?: React.ReactNode;
}) {
  const t = useTranslations("booking.single");
  const tc = useTranslations();
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const room = data.left === null ? Infinity : Math.max(0, data.left);

  function toggle(id: string) {
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  }

  function submit() {
    if (picked.length === 0) return;
    const ordered = data.sessions.filter((s) => picked.includes(s.id)).map((s) => s.id);
    startTransition(async () => {
      const res = await portalBookSessions({ package_id: packageId, session_ids: ordered });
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
      <ul className="grid gap-2.5">
        {data.sessions.map((s) => {
          const line = `${timeRange(tc, s.starts_at, s.ends_at)} · ${sessionKind(tc, s)}`;
          if (s.mine) {
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-muted px-4 py-3.5">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-body font-semibold">{formatClassDay(s.class_date)}</span>
                  <span className="text-meta text-muted-foreground">{line}</span>
                </span>
                <StatusPill tone="ok">{t("booked")}</StatusPill>
              </li>
            );
          }
          const on = picked.includes(s.id);
          const disabled = !on && picked.length >= room;
          return (
            <li key={s.id}>
              <label
                className={cn(
                  "flex items-center gap-3.5 rounded-2xl bg-card transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                  on ? "border-2 border-foreground px-[15px] py-[13px]" : "border px-4 py-3.5",
                  disabled ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer hover:bg-muted/50",
                )}
              >
                <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => toggle(s.id)} />
                <TickBox on={on} disabled={disabled} />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-body font-semibold">{formatClassDay(s.class_date)}</span>
                  <span className="text-meta text-muted-foreground">{line}</span>
                </span>
                {s.full ? <StatusPill tone="warn">{t("full")}</StatusPill> : null}
              </label>
            </li>
          );
        })}
      </ul>
      {children}
      <StickyActionBar summary={<BarSummary label={t("picked")} value={t("pickedCount", { count: picked.length })} />}>
        <Button size="lg" disabled={pending || picked.length === 0} onClick={submit}>
          {t("submit", { count: picked.length })}
        </Button>
      </StickyActionBar>
    </>
  );
}
