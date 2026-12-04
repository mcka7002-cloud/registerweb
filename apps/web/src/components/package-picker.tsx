"use client";

import { useTranslations } from "next-intl";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Segmented } from "@/components/ui/segmented";
import { classTypesText, type Translate } from "@/lib/class-label";
import { packageAfterSwitch, sharedDiscount, type GroupedPackage, type PackageChoice } from "@/lib/package-groups";

/**
 * Figma M3c/M3d: class type chips, then the length (1 เดือน / 3 เดือน), above the list of packages. Each row is left out
 * when there is nothing to choose, so a branch with only Basic 30-day packages looks as before.
 */
export function PackageFilter<P extends GroupedPackage>({
  choice,
  onPick,
}: {
  choice: PackageChoice<P>;
  /** The package to select after the switch. */
  onPick: (id: string) => void;
}) {
  const t = useTranslations() as unknown as Translate;
  const { groups, group, durations, days } = choice;
  if (!group) return null;
  const lengthLabel = (d: number) => {
    const text = d % 30 === 0 ? t("package.months", { count: d / 30 }) : t("package.daysOnly", { days: d });
    const percent = sharedDiscount(group.packages.filter((p) => p.duration_days === d));
    return percent ? `${text} (${t("package.discount", { percent })})` : text;
  };
  return (
    <>
      {groups.length > 1 ? (
        <div role="radiogroup" aria-label={t("package.classTypes")} className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <ChoiceChip key={g.key} role="radio" selected={g.key === group.key} onClick={() => onPick(packageAfterSwitch(g, days).id)}>
              {classTypesText(t, g.types)}
            </ChoiceChip>
          ))}
        </div>
      ) : null}
      {durations.length > 1 ? (
        <Segmented
          fill
          aria-label={t("package.length")}
          value={String(days)}
          onValueChange={(d) => onPick(packageAfterSwitch(group, Number(d)).id)}
          options={durations.map((d) => ({ value: String(d), label: lengthLabel(d) }))}
        />
      ) : null}
    </>
  );
}

/** Price on the right of a package: the regular price crossed out above a reduced one. */
export function PackagePrice({ price, listPrice, unit }: { price: number; listPrice: number | null; unit: string }) {
  const t = useTranslations("package");
  const n = (v: number) => new Intl.NumberFormat("th-TH").format(v);
  return (
    <span className="grid shrink-0 justify-items-end whitespace-nowrap">
      {listPrice ? (
        <span className="text-meta text-muted-foreground">
          <span className="sr-only">{t("listPrice", { amount: n(listPrice) })}</span>
          <s aria-hidden className="tabular-nums">
            {n(listPrice)}
          </s>
        </span>
      ) : null}
      <span className="flex items-baseline gap-1">
        <span className="font-heading text-[1.375rem] leading-[1.35] font-medium tabular-nums">{n(price)}</span>
        <span className="text-meta text-muted-foreground">{unit}</span>
      </span>
    </span>
  );
}
