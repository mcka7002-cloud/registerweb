"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { bookTrial } from "../actions";
import type { SessionSlot } from "../queries";
import { sessionDate, sessionTime } from "../shared";
import { sessionKind } from "@/lib/class-label";

export function BookTrialDialog({
  registrationId,
  branchName,
  sessions,
  currentSessionId,
}: {
  registrationId: string;
  branchName: string;
  sessions: SessionSlot[];
  currentSessionId: string | null;
}) {
  const t = useTranslations("trial.book");
  const tc = useTranslations();
  const router = useRouter();
  const { pending, run } = useRunAction();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(currentSessionId);

  const byDate = new Map<string, SessionSlot[]>();
  for (const s of sessions) byDate.set(s.class_date, [...(byDate.get(s.class_date) ?? []), s]);

  function submit() {
    if (!picked) return;
    const s = sessions.find((x) => x.id === picked);
    run(
      () => bookTrial({ registration_id: registrationId, session_id: picked }),
      () => {
        toast.success(t("success", { date: s ? `${sessionDate(s.class_date)} ${sessionTime(s)}` : "" }));
        setOpen(false);
        router.refresh();
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setPicked(currentSessionId);
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg" variant={currentSessionId ? "outline" : "default"}>
          <CalendarPlus /> {currentSessionId ? t("rebook") : t("button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description", { branch: branchName })}
            {currentSessionId ? <span className="mt-1 block font-semibold text-primary">{t("rebookWarning")}</span> : null}
          </DialogDescription>
        </DialogHeader>
        {sessions.length === 0 ? (
          <p className="rounded-md bg-muted p-4 text-label text-muted-foreground">{t("noSessions")}</p>
        ) : (
          <div className="grid max-h-[50vh] gap-4 overflow-y-auto pr-1">
            {[...byDate.entries()].map(([date, slots]) => (
              <div key={date} className="grid gap-2">
                <p className="text-label font-semibold">{sessionDate(date)}</p>
                <div role="radiogroup" aria-label={sessionDate(date)} className="flex flex-wrap gap-2">
                  {slots.map((s) => {
                    const active = picked === s.id;
                    return (
                      <ChoiceChip key={s.id} role="radio" selected={active} onClick={() => setPicked(s.id)}>
                        {sessionTime(s)} {sessionKind(tc, s)}
                        {s.id === currentSessionId ? <span className="text-help">({t("current")})</span> : null}
                      </ChoiceChip>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button size="lg" disabled={pending || !picked || picked === currentSessionId} onClick={submit}>
            {pending ? t("saving") : t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
