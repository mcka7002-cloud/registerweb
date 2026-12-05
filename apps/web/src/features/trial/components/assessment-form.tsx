"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunAction } from "@/features/admin/use-run-action";
import { packageLabel } from "@/lib/class-label";
import { cn, formatBaht } from "@/lib/utils";
import { recordTrial } from "../actions";
import type { TemplateOption } from "../queries";
import { SKILLS, type Skill, type TrialNotes } from "../shared";

const NONE = "none";
type Scores = Record<Skill, number | null>;

/**
 * Trial assessment (Figma T2): attended chips, four skills scored 1–5 with 44 px round buttons, optional note and
 * recommended package, one Primary "บันทึกผลประเมิน" → `record_trial`.
 */
export function AssessmentForm({
  registrationId,
  templates,
  initial,
  initialAttended,
}: {
  registrationId: string;
  templates: TemplateOption[];
  initial: TrialNotes | null;
  initialAttended: boolean;
}) {
  const t = useTranslations("trial");
  const tc = useTranslations();
  const router = useRouter();
  const { pending, run } = useRunAction();
  const [attended, setAttended] = useState<boolean>(initial ? initialAttended : true);
  const [scores, setScores] = useState<Scores>(() => {
    const s = {} as Scores;
    for (const k of SKILLS) s[k] = initial?.scores?.[k] ?? null;
    return s;
  });
  const [note, setNote] = useState(initial?.note ?? "");
  const [templateId, setTemplateId] = useState<string>(
    initial?.recommended_template_id && templates.some((x) => x.id === initial.recommended_template_id)
      ? initial.recommended_template_id
      : NONE,
  );
  const [showMissing, setShowMissing] = useState(false);

  const complete = !attended || SKILLS.every((k) => scores[k] != null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) {
      setShowMissing(true);
      toast.error(t("form.scoresRequired"));
      return;
    }
    run(
      () =>
        recordTrial({
          registration_id: registrationId,
          attended,
          scores,
          note,
          recommended_template_id: templateId === NONE ? null : templateId,
        }),
      () => {
        toast.success(t("form.saved"));
        router.refresh();
      },
    );
  }

  const label = (x: TemplateOption) =>
    `${packageLabel(tc, { class_types: x.class_types, sessions: x.sessions, days: x.duration_days })} · ${tc("package.baht", { amount: formatBaht(x.price) })}`;

  return (
    <form onSubmit={submit} className="grid gap-[18px]">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-label font-semibold">{t("form.attendedQuestion")}</legend>
        <div role="radiogroup" aria-label={t("form.attendedQuestion")} className="flex flex-wrap gap-2">
          <ChoiceChip role="radio" selected={attended} onClick={() => setAttended(true)}>
            {t("form.yes")}
          </ChoiceChip>
          <ChoiceChip role="radio" selected={!attended} onClick={() => setAttended(false)}>
            {t("form.no")}
          </ChoiceChip>
        </div>
      </fieldset>

      {attended ? (
        <fieldset className="grid gap-3.5">
          <legend className="mb-3.5 text-meta text-muted-foreground">{t("form.scoresTitle")}</legend>
          {SKILLS.map((k) => {
            const missing = showMissing && scores[k] == null;
            return (
              <div key={k} className="grid gap-2">
                <span id={`skill-${k}`} className="text-label font-semibold">
                  {t(`skills.${k}`)}
                </span>
                <div role="radiogroup" aria-labelledby={`skill-${k}`} aria-invalid={missing || undefined} className="flex gap-2.5">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = scores[k] === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={t("form.scoreLabel", { skill: t(`skills.${k}`), score: n })}
                        onClick={() => setScores((s) => ({ ...s, [k]: n }))}
                        className={cn(
                          "flex size-11 shrink-0 items-center justify-center rounded-full border text-label font-semibold transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : missing
                              ? "border-[1.5px] border-primary bg-card text-foreground"
                              : "bg-card text-foreground hover:bg-muted",
                        )}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {showMissing && !complete ? (
            <p role="alert" className="text-label font-semibold text-primary">
              {t("form.scoresRequired")}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      <Field label={t("form.note")} htmlFor="trial-note">
        <Input
          id="trial-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("form.notePlaceholder")}
          maxLength={2000}
        />
      </Field>

      <Field label={t("form.recommended")} htmlFor="trial-template">
        <Select value={templateId} onValueChange={setTemplateId}>
          <SelectTrigger id="trial-template" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t("form.noRecommendation")}</SelectItem>
            {templates.map((x) => (
              <SelectItem key={x.id} value={x.id}>
                {label(x)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? t("form.saving") : t("form.save")}
      </Button>
    </form>
  );
}
