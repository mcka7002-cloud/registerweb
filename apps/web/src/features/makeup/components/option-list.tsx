"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { bookMakeup, type MakeupOption } from "../actions";
import { shortDay } from "../dates";

/** The classes a right may be used for, then one confirm step. Staff may still pick a full class. */
export function OptionList({
  rightId,
  options,
  staff = false,
  onBooked,
}: {
  rightId: string;
  options: MakeupOption[];
  staff?: boolean;
  onBooked: () => void;
}) {
  const t = useTranslations("makeup");
  const { pending, run } = useRunAction();
  const [picked, setPicked] = useState<MakeupOption | null>(null);
  const line = (o: MakeupOption) => `${shortDay(o.class_date)} · ${o.starts_at.slice(0, 5)}–${o.ends_at.slice(0, 5)}`;

  if (options.length === 0) {
    return (
      <div className="grid gap-1 rounded-xl border bg-card p-5">
        <p className="text-label font-semibold">{t("noOptions")}</p>
        <p className="text-meta text-muted-foreground">{t("noOptionsHint")}</p>
      </div>
    );
  }

  return (
    <>
      <ul className="divide-y rounded-xl border bg-card px-4">
        {options.map((o) => {
          const full = o.free !== null && o.free <= 0;
          return (
            <li key={o.id} className="flex min-h-14 items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-label font-medium tabular-nums">{line(o)}</span>
                {o.free !== null ? (
                  <span className="block text-meta text-muted-foreground">{full ? t("full") : t("free_seats", { count: o.free })}</span>
                ) : null}
              </span>
              <Button variant="outline" size="lg" disabled={pending || (full && !staff)} aria-label={`${t("pick")} ${line(o)}`} onClick={() => setPicked(o)}>
                {t("pick")}
              </Button>
            </li>
          );
        })}
      </ul>
      <Dialog open={picked !== null} onOpenChange={(open) => !open && setPicked(null)}>
        {picked ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("pickTitle")}</DialogTitle>
              <DialogDescription>{line(picked)}</DialogDescription>
            </DialogHeader>
            <p className="text-label">{t("pickWarn")}</p>
            <DialogFooter>
              <Button variant="outline" size="lg" onClick={() => setPicked(null)}>
                {t("pickAgain")}
              </Button>
              <Button
                size="lg"
                disabled={pending}
                onClick={() =>
                  run(
                    () => bookMakeup({ right_id: rightId, session_id: picked.id }),
                    () => {
                      setPicked(null);
                      toast.success(t("picked"));
                      onBooked();
                    },
                  )
                }
              >
                {t("pickConfirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
