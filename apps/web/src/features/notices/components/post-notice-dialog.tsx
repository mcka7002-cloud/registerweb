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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckboxField } from "@/features/admin/components/checkbox-field";
import { thaiWeekdayDate } from "@/features/students/format";
import { cn, errorKey, formatThaiDate } from "@/lib/utils";
import { postNotice } from "../actions";
import { ALL_BRANCHES, NOTICE_MAX_LENGTH, noticeLength, showUntilRange } from "../shared";
import { NoticeCard } from "./notice-card";

type Problems = Partial<Record<"branch" | "body" | "date" | "form", string>>;

/**
 * D12b · ลงประกาศ: branch (admins also "ทุกสาขา"), the text with a 200-character counter, the last day it shows
 * (today .. today + 90), and the card parents will see. `post_notice` decides who may post where.
 */
export function PostNoticeDialog({
  branches,
  isAdmin,
  today,
}: {
  branches: { id: string; name: string }[];
  isAdmin: boolean;
  /** Bangkok date the page was drawn, YYYY-MM-DD. */
  today: string;
}) {
  const t = useTranslations("notices");
  const tc = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState("");
  const [body, setBody] = useState("");
  const [showUntil, setShowUntil] = useState("");
  const [important, setImportant] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const [pending, startTransition] = useTransition();

  const range = showUntilRange(today);
  const length = noticeLength(body);
  const chosen = branches.find((b) => b.id === branch);
  const audience = branch === ALL_BRANCHES ? t("form.audienceAll") : (chosen?.name ?? t("form.audienceNone"));
  const from = branch === ALL_BRANCHES ? t("parent.fromSchool") : t("parent.fromBranch", { branch: chosen?.name ?? t("form.audienceNone") });
  const clear = (...fields: (keyof Problems)[]) =>
    setProblems((p) => ({ ...p, ...Object.fromEntries(fields.map((f) => [f, undefined])) }));

  function onOpenChange(next: boolean) {
    if (next) {
      setBranch(!isAdmin && branches.length === 1 ? branches[0].id : "");
      setBody("");
      setShowUntil("");
      setImportant(false);
      setProblems({});
    }
    setOpen(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: Problems = {
      branch: branch ? undefined : t("form.branchRequired"),
      body: length === 0 ? tc("errors.BODY_REQUIRED") : undefined,
      date: showUntil ? undefined : t("form.dateRequired"),
    };
    setProblems(found);
    if (found.branch || found.body || found.date) return;

    startTransition(async () => {
      const res = await postNotice({ branch, body, show_until: showUntil, important });
      if (res.ok) {
        toast.success(t("form.done"));
        setOpen(false);
        router.refresh();
        return;
      }
      if (res.code === "BODY_REQUIRED" || res.code === "BODY_TOO_LONG") setProblems({ body: tc(errorKey(res.code)) });
      else if (res.code === "BAD_DATE") setProblems({ date: tc(errorKey(res.code)) });
      else setProblems({ form: tc(errorKey(res.code)) });
    });
  }

  const where = important ? t("form.whereImportant") : t("form.whereNormal");
  const effect = showUntil
    ? t("form.effect", { where, audience, date: formatThaiDate(showUntil, { day: "numeric", month: "short" }) })
    : t("form.effectNoDate", { where, audience });
  const dateHint = showUntil
    ? t("form.showUntilChosen", { date: thaiWeekdayDate(showUntil), max: formatThaiDate(range.max) })
    : t("form.showUntilHint", { max: formatThaiDate(range.max) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="min-h-11">
          {t("post")}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-[640px] sm:p-8">
        <form onSubmit={submit} noValidate className="grid min-w-0 gap-4">
          <DialogHeader>
            <DialogTitle className="text-left text-2xl leading-[1.35]">{t("form.title")}</DialogTitle>
          </DialogHeader>

          <Field label={t("form.branch")} htmlFor="notice-branch" required error={problems.branch}>
            <Select
              value={branch}
              onValueChange={(v) => {
                setBranch(v);
                clear("branch", "form");
              }}
            >
              <SelectTrigger
                id="notice-branch"
                className="w-full"
                aria-required
                aria-invalid={problems.branch ? true : undefined}
                aria-describedby={problems.branch ? "notice-branch-error" : undefined}
              >
                <SelectValue placeholder={t("form.branchPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {isAdmin ? (
                  <SelectItem value={ALL_BRANCHES} className="min-h-11">
                    {t("allBranches")}
                  </SelectItem>
                ) : null}
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id} className="min-h-11">
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label={t("form.body")} htmlFor="notice-body" required error={problems.body}>
            <textarea
              id="notice-body"
              value={body}
              maxLength={NOTICE_MAX_LENGTH}
              rows={3}
              placeholder={t("form.bodyPlaceholder")}
              aria-required
              aria-invalid={problems.body ? true : undefined}
              aria-describedby={problems.body ? "notice-body-error" : "notice-body-count"}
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
              id="notice-body-count"
              className={cn("text-right text-help tabular-nums", length > NOTICE_MAX_LENGTH ? "font-semibold text-primary" : "text-muted-foreground")}
            >
              {t("form.count", { count: length, max: NOTICE_MAX_LENGTH })}
            </p>
          </Field>

          <Field label={t("form.showUntil")} htmlFor="notice-until" required hint={dateHint} error={problems.date}>
            <Input
              id="notice-until"
              type="date"
              min={range.min}
              max={range.max}
              value={showUntil}
              aria-required
              aria-invalid={problems.date ? true : undefined}
              aria-describedby={problems.date ? "notice-until-error" : "notice-until-hint"}
              onChange={(e) => {
                setShowUntil(e.target.value);
                clear("date", "form");
              }}
            />
          </Field>

          <CheckboxField
            id="notice-important"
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
              date={formatThaiDate(today)}
            />
          </div>

          <p className="text-meta text-muted-foreground">{isAdmin ? effect : `${effect} · ${t("form.managerHint")}`}</p>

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
              {t("form.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
