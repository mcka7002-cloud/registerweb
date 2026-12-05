"use client";

import { useTranslations } from "next-intl";
import { CLASS_TYPES, type ClassType } from "@registerweb/domain";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ageGroupText } from "@/lib/class-label";

export interface ScheduleKindForm {
  class_type: ClassType;
  /** Text of the two age boxes; "" = no limit. */
  age_min: string;
  age_max: string;
  custom: boolean;
  capacity: string;
}

/** The school's age groups (poster, sheet แพ็กเกจและคลาส). */
const AGE_PRESETS: [number | null, number | null][] = [
  [null, null],
  [4, 8],
  [9, null],
];
const text = (n: number | null) => (n === null ? "" : String(n));
const num = (v: string) => (v === "" ? null : Number(v));

export function kindForm(s?: { class_type: ClassType; age_min: number | null; age_max: number | null; capacity: number | null }): ScheduleKindForm {
  const min = s?.age_min ?? null;
  const max = s?.age_max ?? null;
  return {
    class_type: s?.class_type ?? "basic",
    age_min: text(min),
    age_max: text(max),
    custom: !AGE_PRESETS.some(([a, b]) => a === min && b === max),
    capacity: text(s?.capacity ?? null),
  };
}

export const kindInput = (f: ScheduleKindForm) => ({
  class_type: f.class_type,
  age_min: num(f.age_min),
  age_max: num(f.age_max),
  capacity: num(f.capacity),
});
export const agesWrong = (f: ScheduleKindForm) => f.age_min !== "" && f.age_max !== "" && Number(f.age_min) > Number(f.age_max);

/** Class type, age group and size of a weekly class (Figma D9b), shared by the add and edit dialogs. */
export function ScheduleKindFields({ value, onChange }: { value: ScheduleKindForm; onChange: (v: ScheduleKindForm) => void }) {
  const t = useTranslations("admin.schedule");
  const tc = useTranslations();
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-meta font-semibold">{t("classType")}</legend>
        <div role="radiogroup" aria-label={t("classType")} className="flex flex-wrap gap-2">
          {CLASS_TYPES.map((x) => (
            <ChoiceChip key={x} role="radio" selected={value.class_type === x} onClick={() => onChange({ ...value, class_type: x })}>
              {tc(`classType.${x}`)}
            </ChoiceChip>
          ))}
        </div>
        <p className="text-help text-muted-foreground">{t("classTypeHint")}</p>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-meta font-semibold">{t("ageGroup")}</legend>
        <div role="radiogroup" aria-label={t("ageGroup")} className="flex flex-wrap gap-2">
          {AGE_PRESETS.map(([min, max]) => (
            <ChoiceChip
              key={`${min}-${max}`}
              role="radio"
              selected={!value.custom && value.age_min === text(min) && value.age_max === text(max)}
              onClick={() => onChange({ ...value, custom: false, age_min: text(min), age_max: text(max) })}
            >
              {ageGroupText(tc, min, max)}
            </ChoiceChip>
          ))}
          <ChoiceChip role="radio" selected={value.custom} onClick={() => onChange({ ...value, custom: true })}>
            {t("ageCustom")}
          </ChoiceChip>
        </div>
        {value.custom ? (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label={t("ageMin")} htmlFor="s-age-min" error={agesWrong(value) ? t("ageBad") : undefined}>
              <Input
                id="s-age-min"
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                value={value.age_min}
                onChange={(e) => onChange({ ...value, age_min: e.target.value })}
              />
            </Field>
            <Field label={t("ageMax")} htmlFor="s-age-max">
              <Input
                id="s-age-max"
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                value={value.age_max}
                onChange={(e) => onChange({ ...value, age_max: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <p className="text-help text-muted-foreground">{t("ageHint")}</p>
      </fieldset>
      <Field label={t("capacity")} htmlFor="s-cap" hint={t("capacityHint")}>
        <Input
          id="s-cap"
          type="number"
          inputMode="numeric"
          min={1}
          value={value.capacity}
          onChange={(e) => onChange({ ...value, capacity: e.target.value })}
        />
      </Field>
    </>
  );
}
