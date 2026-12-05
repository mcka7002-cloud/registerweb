"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { cn, errorKey } from "@/lib/utils";
import { logFollowUpCall } from "../actions";
import { FOLLOW_UP_RESULTS, phoneText, type FollowUpReason, type FollowUpResult } from "../shared";

const NOTE_MAX = 300;

type Problems = Partial<Record<"result" | "note" | "form", string>>;

export interface CallDialogProps {
  studentId: string;
  /** Nickname, or the full name when there is none. */
  name: string;
  reason: FollowUpReason;
  days: number;
  /** "8 ธ.ค. 2569", or null when the child never came. */
  lastAttended: string | null;
  /** "แม่", or "ตัวนักเรียน" for an adult's own number. */
  who: string;
  phone: string | null;
}

/**
 * D11b · บันทึกการโทร: the reason line with the number to call, the result (คุยแล้ว / ไม่รับสาย / แจ้งว่าเลิกเรียน), a
 * note and what each result does. Saved through `log_follow_up_call`; after "แจ้งว่าเลิกเรียน" the database leaves the
 * child off the list, so the refreshed page no longer shows the row.
 */
export function CallDialog({ studentId, name, reason, days, lastAttended, who, phone }: CallDialogProps) {
  const t = useTranslations("followup");
  const tc = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<FollowUpResult | null>(null);
  const [note, setNote] = useState("");
  const [problems, setProblems] = useState<Problems>({});
  const [pending, startTransition] = useTransition();
  const idBase = `call-${studentId}`;

  function onOpenChange(next: boolean) {
    if (next) {
      setResult(null);
      setNote("");
      setProblems({});
    }
    setOpen(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!result) {
      setProblems({ result: t("dialog.resultRequired") });
      return;
    }
    startTransition(async () => {
      const res = await logFollowUpCall({ student_id: studentId, result, note });
      if (res.ok) {
        toast.success(result === "quit" ? t("dialog.removed", { name }) : t("dialog.saved", { name }));
        setOpen(false);
        router.refresh();
        return;
      }
      if (res.code === "NOTE_TOO_LONG") setProblems({ note: tc(errorKey(res.code)) });
      else if (res.code === "BAD_RESULT") setProblems({ result: t("dialog.resultRequired") });
      else setProblems({ form: tc(errorKey(res.code)) });
    });
  }

  const line = [
    t(`dialog.reason.${reason}`, { days }),
    lastAttended ? t("lastAttendedLine", { date: lastAttended }) : t("neverAttended"),
  ].join(" · ");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11 w-full sm:w-auto" aria-label={t("callButtonFor", { name })}>
          {t("callButton")}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-[640px] sm:p-8">
        <form onSubmit={submit} noValidate className="grid min-w-0 gap-5">
          <DialogHeader className="gap-1.5">
            <DialogTitle className="text-left text-2xl leading-[1.35] break-words">{t("dialog.title", { name })}</DialogTitle>
            <DialogDescription className="text-left text-meta text-muted-foreground">
              {line}
              {" · "}
              {phone ? (
                <a
                  href={`tel:${phone}`}
                  className="-my-2.5 inline-flex min-h-11 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                  aria-label={t("callTo", { who, phone: phoneText(phone) })}
                >
                  <Phone className="size-3.5" aria-hidden />
                  {who} {phoneText(phone)}
                </a>
              ) : (
                <>
                  {who} {t("noPhone")}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <p id={`${idBase}-result-label`} className="text-label font-medium">
              {t("dialog.result")}
            </p>
            <div
              role="radiogroup"
              aria-labelledby={`${idBase}-result-label`}
              aria-describedby={problems.result ? `${idBase}-result-error` : undefined}
              className="flex flex-wrap gap-2"
            >
              {FOLLOW_UP_RESULTS.map((r) => (
                <ChoiceChip
                  key={r}
                  role="radio"
                  selected={result === r}
                  onClick={() => {
                    setResult(r);
                    setProblems((p) => ({ ...p, result: undefined, form: undefined }));
                  }}
                >
                  {t(`results.${r}`)}
                </ChoiceChip>
              ))}
            </div>
            {problems.result ? (
              <p id={`${idBase}-result-error`} role="alert" className="text-label font-semibold text-primary">
                {problems.result}
              </p>
            ) : null}
          </div>

          <Field label={t("dialog.note")} htmlFor={`${idBase}-note`} error={problems.note}>
            <textarea
              id={`${idBase}-note`}
              value={note}
              maxLength={NOTE_MAX}
              rows={3}
              placeholder={t("dialog.notePlaceholder")}
              aria-invalid={problems.note ? true : undefined}
              aria-describedby={problems.note ? `${idBase}-note-error` : `${idBase}-note-count`}
              onChange={(e) => {
                setNote(e.target.value);
                setProblems((p) => ({ ...p, note: undefined }));
              }}
              className={cn(
                "w-full rounded-md border border-input bg-card px-3.5 py-3 text-body text-foreground outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30",
                "aria-invalid:border-[1.5px] aria-invalid:border-primary",
              )}
            />
            <p id={`${idBase}-note-count`} className="text-right text-help text-muted-foreground tabular-nums">
              {t("dialog.noteCount", { count: [...note].length })}
            </p>
          </Field>

          <p className="text-meta text-muted-foreground">{t("dialog.explain", { name, until: t(`dialog.until.${reason}`) })}</p>

          {problems.form ? (
            <p role="alert" className="flex items-start gap-2.5 rounded-md bg-primary-soft p-3.5 text-label font-semibold text-primary">
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="min-w-0">{problems.form}</span>
            </p>
          ) : null}

          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {t("dialog.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
