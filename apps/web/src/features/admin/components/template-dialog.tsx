"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CLASS_TYPES, type ClassType } from "@registerweb/domain";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { packageLabel } from "@/lib/class-label";
import { saveTemplate } from "../actions";
import type { TemplateRow } from "../queries";
import { useRunAction } from "../use-run-action";
import { ALL_BRANCHES, BranchScopeField } from "./branch-scope-field";
import { CheckboxField } from "./checkbox-field";
import { PriceChange, PriceEffect } from "./price-change";

interface FormState {
  branch: string;
  name: string;
  class_types: ClassType[];
  price: string;
  list_price: string;
  sessions: string;
  weekly_limit: string;
  duration_days: string;
  makeup_allowed: string;
  sort_order: string;
  is_active: boolean;
}

function toForm(t?: TemplateRow): FormState {
  return {
    branch: t?.branch_id ?? ALL_BRANCHES,
    name: t?.name ?? "",
    class_types: t?.class_types ?? ["basic"],
    price: t ? String(t.price) : "",
    list_price: t?.list_price != null ? String(t.list_price) : "",
    sessions: t?.sessions != null ? String(t.sessions) : "",
    weekly_limit: t?.weekly_limit != null ? String(t.weekly_limit) : "",
    duration_days: t ? String(t.duration_days) : "30",
    makeup_allowed: t ? String(t.makeup_allowed) : "1",
    sort_order: t ? String(t.sort_order) : "0",
    is_active: t?.is_active ?? true,
  };
}

export const DIALOG_CLASS = "max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto p-8 sm:max-w-[560px]";
export const DIALOG_TITLE_CLASS = "pr-6 text-2xl leading-[1.35]";

/**
 * Add or edit a package template. Editing a price goes through the confirm step from Figma D5b (old → new, which
 * branches, what it affects) before the existing `saveTemplate` runs.
 */
export function TemplateDialog({
  template,
  branches,
  vatIncluded,
  trigger,
}: {
  template?: TemplateRow;
  branches: { id: string; code: string; name: string }[];
  /** Prices include VAT in every branch that charges it: label the price field "รวมภาษีมูลค่าเพิ่ม". */
  vatIncluded: boolean;
  trigger: React.ReactNode;
}) {
  const t = useTranslations("admin.packages");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [form, setForm] = useState<FormState>(toForm(template));
  const { pending, run } = useRunAction();
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const label = packageLabel(tc, {
    class_types: form.class_types,
    sessions: form.sessions === "" ? null : Number(form.sessions),
    days: Number(form.duration_days) || 0,
  });
  const listPriceTooLow = form.list_price !== "" && Number(form.list_price) <= Number(form.price);
  const toggleType = (x: ClassType) =>
    set("class_types", form.class_types.includes(x) ? form.class_types.filter((y) => y !== x) : [...form.class_types, x]);

  function onOpenChange(next: boolean) {
    if (next) {
      setForm(toForm(template));
      setStep("form");
    }
    setOpen(next);
  }

  function save() {
    run(
      () =>
        saveTemplate({
          id: template?.id ?? null,
          branch_id: form.branch === ALL_BRANCHES ? null : form.branch,
          name: form.name,
          class_types: form.class_types,
          price: Number(form.price),
          list_price: form.list_price === "" ? null : Number(form.list_price),
          sessions: form.sessions === "" ? null : Number(form.sessions),
          weekly_limit: form.weekly_limit === "" ? null : Number(form.weekly_limit),
          duration_days: Number(form.duration_days),
          makeup_allowed: Number(form.makeup_allowed),
          sort_order: Number(form.sort_order),
          is_active: form.is_active,
        }),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (template && Number(form.price) !== template.price) setStep("confirm");
    else save();
  }

  function submitConfirm(e: React.FormEvent) {
    e.preventDefault();
    save();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        {step === "confirm" && template ? (
          <form onSubmit={submitConfirm} className="grid gap-4">
            <DialogHeader>
              <DialogTitle className={DIALOG_TITLE_CLASS}>{t("priceTitle", { label })}</DialogTitle>
            </DialogHeader>
            <Field label={vatIncluded ? t("newPriceVat") : t("newPrice")} htmlFor="p-new-price">
              <Input
                id="p-new-price"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                required
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
              />
            </Field>
            <BranchScopeField id="p-confirm-branch" value={form.branch} onChange={(v) => set("branch", v)} branches={branches} />
            <PriceChange from={template.price} to={Number(form.price) || 0} />
            {listPriceTooLow ? (
              <p role="alert" className="text-label font-semibold text-primary">
                {t("listPriceTooLow")}
              </p>
            ) : null}
            <PriceEffect />
            <DialogFooter className="gap-3">
              <Button type="button" variant="secondary" size="lg" onClick={() => setStep("form")}>
                {tc("actions.cancel")}
              </Button>
              <Button type="submit" size="lg" disabled={pending || listPriceTooLow}>
                {t("saveNewPrice")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={submitForm} className="grid gap-4">
            <DialogHeader>
              <DialogTitle className={DIALOG_TITLE_CLASS}>
                {template ? t("editTitle", { label }) : t("addTitle")}
              </DialogTitle>
            </DialogHeader>
            <Field label={t("name")} htmlFor="p-name">
              <Input id="p-name" required value={form.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-meta font-semibold">{t("classTypes")}</legend>
              <div className="flex flex-wrap gap-2">
                {CLASS_TYPES.map((x) => (
                  <ChoiceChip key={x} selected={form.class_types.includes(x)} onClick={() => toggleType(x)}>
                    {tc(`classType.${x}`)}
                  </ChoiceChip>
                ))}
              </div>
              <p className="text-help text-muted-foreground">
                {form.class_types.length === 0 ? <span className="font-semibold text-primary">{t("classTypesRequired")}</span> : t("classTypesHint")}
              </p>
            </fieldset>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field label={vatIncluded ? t("priceVat") : t("price")} htmlFor="p-price">
                <Input
                  id="p-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  required
                  value={form.price}
                  onChange={(e) => set("price", e.target.value)}
                />
              </Field>
              <Field
                label={t("listPrice")}
                htmlFor="p-list-price"
                hint={t("listPriceHint")}
                error={listPriceTooLow ? t("listPriceTooLow") : undefined}
              >
                <Input
                  id="p-list-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  aria-invalid={listPriceTooLow || undefined}
                  value={form.list_price}
                  onChange={(e) => set("list_price", e.target.value)}
                />
              </Field>
              <Field label={t("sessions")} htmlFor="p-sessions" hint={t("sessionsHint")}>
                <Input
                  id="p-sessions"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder={t("unlimited")}
                  value={form.sessions}
                  onChange={(e) => set("sessions", e.target.value)}
                />
              </Field>
              <Field label={t("weeklyLimit")} htmlFor="p-week" hint={t("weeklyLimitHint")}>
                <Input
                  id="p-week"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder={t("noLimit")}
                  value={form.weekly_limit}
                  onChange={(e) => set("weekly_limit", e.target.value)}
                />
              </Field>
              <Field label={t("durationDays")} htmlFor="p-days">
                <Input
                  id="p-days"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  required
                  value={form.duration_days}
                  onChange={(e) => set("duration_days", e.target.value)}
                />
              </Field>
              <Field label={t("makeupAllowed")} htmlFor="p-makeup">
                <Input
                  id="p-makeup"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  required
                  value={form.makeup_allowed}
                  onChange={(e) => set("makeup_allowed", e.target.value)}
                />
              </Field>
            </div>
            <BranchScopeField id="p-branch" value={form.branch} onChange={(v) => set("branch", v)} branches={branches} />
            <Field label={t("sortOrder")} htmlFor="p-sort" hint={t("sortOrderHint")} className="sm:max-w-[calc(50%-0.5rem)]">
              <Input
                id="p-sort"
                type="number"
                inputMode="numeric"
                required
                value={form.sort_order}
                onChange={(e) => set("sort_order", e.target.value)}
              />
            </Field>
            <CheckboxField id="p-active" label={t("isActive")} checked={form.is_active} onChange={(v) => set("is_active", v)} />
            <DialogFooter className="gap-3">
              <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
                {tc("actions.cancel")}
              </Button>
              <Button type="submit" size="lg" disabled={pending || listPriceTooLow || form.class_types.length === 0}>
                {tc("actions.save")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
