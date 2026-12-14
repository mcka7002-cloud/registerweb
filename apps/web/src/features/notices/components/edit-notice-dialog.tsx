"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CheckboxField } from "@/features/admin/components/checkbox-field";
import { thaiWeekdayDate } from "@/features/students/format";
import { cn, errorKey, formatThaiDate } from "@/lib/utils";
import { editNotice } from "../actions";
import { NOTICE_MAX_LENGTH, noticeLength, showUntilRange } from "../shared";
import { NoticeCard } from "./notice-card";

type Problems = Partial<Record<"body" | "date" | "form", string>>;

/**
 * D12c · แก้ประกาศ (answer 145): the text and the last day of a notice that still shows, with the card parents will see.
 * The branch cannot change (post a new notice for that). `edit_notice` decides who may edit and keeps the old text in the
 * history; a notice taken down or ended meanwhile closes the dialog and shows the list as it is now.
 */
export function EditNoticeDialog({
  noticeId,
  body: savedBody,
  showUntil: savedUntil,
  important: savedImportant,
  from,
  postedOn,
  today,
}: {
  noticeId: string;
  body: string;
  /** YYYY-MM-DD. */
  showUntil: string;
  important: boolean;
  /** The card's heading for parents: "ประกาศจาก…". */
  from: string;
  /** The date shown on the card, already formatted. */
  postedOn: string;
  /** Bangkok date the page was drawn, YYYY-MM-DD. */
  today: string;
}) {
  const t = useTranslations("notices");
  const tc = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(savedBody);
  const [showUntil, setShowUntil] = useState(savedUntil);
  const [important, setImportant] = useState(savedImportant);
  const [problems, setProblems] = useState<Problems>({});
  const [pending, startTransition] = useTransition();

  const range = showUntilRange(today);
  const length = noticeLength(body);
  const clear = (...fields: (keyof Problems)[]) =>
    setProblems((p) => ({ ...p, ...Object.fromEntries(fields.map((f) => [f, undefined])) }));

  function onOpenChange(next: boolean) {
    if (next) {
      setBody(savedBody);
      setShowUntil(savedUntil);
      setImportant(savedImportant);
      setProblems({});
    }
    setOpen(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: Problems = {
      body: length === 0 ? tc("errors.BODY_REQUIRED") : undefined,
      date: showUntil ? undefined : t("form.dateRequired"),
    };
    const unchanged = body.trim() === savedBody && showUntil === savedUntil && important === savedImportant;
    if (!found.body && !found.date && unchanged) found.form = tc("errors.NO_CHANGE");
    setProblems(found);
    if (found.body || found.date || found.form) return;

    startTransition(async () => {
      const res = await editNotice({ notice_id: noticeId, body, show_until: showUntil, important });
      if (res.ok) {
        toast.success(t("edit.done"));
        setOpen(false);
        router.refresh();
        return;
      }
      if (res.code === "BODY_REQUIRED" || res.code === "BODY_TOO_LONG") setProblems({ body: tc(errorKey(res.code)) });
      else if (res.code === "BAD_DATE") setProblems({ date: tc(errorKey(res.code)) });
      else if (res.code === "ALREADY_DOWN" || res.code === "NOTICE_ENDED") {
        // Someone took it down, or it ended, while the dialog was open: show the list as it is now.
        toast.error(tc(errorKey(res.code)));
        setOpen(false);
        router.refresh();
      } else setProblems({ form: tc(errorKey(res.code)) });
    });
  }

  const dateHint = showUntil
    ? t("form.showUntilChosen", { date: thaiWeekdayDate(showUntil), max: formatThaiDate(range.max) })
    : t("form.showUntilHint", { max: formatThaiDate(range.max) });
  const shortBody = [...savedBody].length > 40 ? `${[...savedBody].slice(0, 40).join("")}…` : savedBody;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="-mx-2 min-h-11 text-primary hover:bg-primary-soft" aria-label={t("edit.buttonFor", { body: shortBody })}>
          {t("edit.button")}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-[640px] sm:p-8">
        <form onSubmit={submit} noValidate className="grid min-w-0 gap-4">
          <DialogHeader>
            <DialogTitle className="text-left text-2xl leading-[1.35]">{t("edit.title")}</DialogTitle>
          </DialogHeader>

          <Field label={t("form.body")} htmlFor={`notice-edit-body-${noticeId}`} required error={problems.body}>
            <textarea
              id={`notice-edit-body-${noticeId}`}
              value={body}
              maxLength={NOTICE_MAX_LENGTH}
              rows={3}
              aria-required
              aria-invalid={problems.body ? true : undefined}
              aria-describedby={problems.body ? `notice-edit-body-${noticeId}-error` : `notice-edit-count-${noticeId}`}
              onChange={(e) => {
                setBody(e.target.value);
                clear("body", "form");
              }}
              className={cn(
                "w-full rounded-md border border-input bg-card px-3.5 py-3 text-body text-foreground outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30",
                "aria-invalid:border-[1.5px] aria-invalid:border-primary",
              )}
            />
            <p
              id={`notice-edit-count-${noticeId}`}
              className={cn("text-right text-help tabular-nums", length > NOTICE_MAX_LENGTH ? "font-semibold text-primary" : "text-muted-foreground")}
            >
              {t("form.count", { count: length, max: NOTICE_MAX_LENGTH })}
            </p>
          </Field>

          <Field label={t("form.showUntil")} htmlFor={`notice-edit-until-${noticeId}`} required hint={dateHint} error={problems.date}>
            <Input
              id={`notice-edit-until-${noticeId}`}
              type="date"
              min={range.min}
              max={range.max}
              value={showUntil}
              aria-required
              aria-invalid={problems.date ? true : undefined}
              aria-describedby={problems.date ? `notice-edit-until-${noticeId}-error` : `notice-edit-until-${noticeId}-hint`}
              onChange={(e) => {
                setShowUntil(e.target.value);
                clear("date", "form");
              }}
            />
          </Field>

          <CheckboxField
            id={`notice-edit-important-${noticeId}`}
            label={t("form.important")}
            checked={important}
            onChange={(v) => {
              setImportant(v);
              clear("form");
            }}
          />

          <div className="grid gap-1.5">
            <p className="text-label font-medium">{t("form.previewLabel")}</p>
            <NoticeCard
              from={from}
              tag={important ? t("important") : undefined}
              body={body.trim() || t("form.previewEmpty")}
              muted={!body.trim()}
              date={postedOn}
            />
          </div>

          <p className="text-meta text-muted-foreground">{t("edit.hint")}</p>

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
              {t("edit.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
