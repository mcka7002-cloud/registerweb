import { CLASS_TYPES, type ClassType } from "@registerweb/domain";

/** The root translator (`useTranslations()` / `await getTranslations()`): the texts come from `common.json`. */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

/** "เบสิค + นักกีฬา", always in the same order. */
export function classTypesText(t: Translate, types: readonly ClassType[]): string {
  return CLASS_TYPES.filter((x) => types.includes(x))
    .map((x) => t(`classType.${x}`))
    .join(" + ");
}

/** "4–8 ปี", "9 ปีขึ้นไป", "ไม่เกิน 6 ปี" or "ทุกวัย". */
export function ageGroupText(t: Translate, min: number | null, max: number | null): string {
  if (min !== null && max !== null) return t("ageGroup.range", { min, max });
  if (min !== null) return t("ageGroup.from", { min });
  if (max !== null) return t("ageGroup.upTo", { max });
  return t("ageGroup.all");
}

export interface ClassKind {
  class_type: ClassType;
  age_min: number | null;
  age_max: number | null;
}

/** What a class is, for lists of classes: "เบสิค · 4–8 ปี", or only "นักกีฬา" when every age may join. */
export function sessionKind(t: Translate, s: ClassKind): string {
  const type = t(`classType.${s.class_type}`);
  return s.age_min === null && s.age_max === null ? type : `${type} · ${ageGroupText(t, s.age_min, s.age_max)}`;
}

export interface PackageKind {
  class_types: readonly ClassType[];
  /** null = unlimited */
  sessions: number | null;
  days: number;
}

/** The name of a package on every screen: "แพ็กเกจเบสิค 8 ครั้ง / 30 วัน" (the stored name is only printed on the order). */
export function packageLabel(t: Translate, p: PackageKind): string {
  const types = classTypesText(t, p.class_types);
  return p.sessions === null
    ? t("package.labelUnlimited", { types, days: p.days })
    : t("package.label", { types, sessions: p.sessions, days: p.days });
}
