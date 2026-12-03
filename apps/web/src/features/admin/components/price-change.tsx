"use client";

import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { formatPrice } from "../format";

/** Old → new price box (Figma D5b "old → new"): sunken, radius 12, Mitr 22 amounts, the new one in red. */
export function PriceChange({ label, from, to }: { label?: string; from: number; to: number }) {
  const t = useTranslations("admin.packages");
  return (
    <div className="grid gap-1.5">
      {label ? <p className="text-meta font-semibold">{label}</p> : null}
      <div className="flex flex-wrap items-center gap-4 rounded-md bg-muted p-4 whitespace-nowrap">
        <div className="grid text-muted-foreground">
          <span className="text-meta">{t("oldPrice")}</span>
          <span className="font-heading text-[1.375rem] leading-[1.35]">{t("baht", { amount: formatPrice(from) })}</span>
        </div>
        <span aria-hidden className="text-[1.375rem] text-muted-foreground">
          →
        </span>
        <div className="grid">
          <span className="text-meta text-muted-foreground">{t("newPriceShort")}</span>
          <span className="font-heading text-[1.375rem] leading-[1.35] text-primary">
            {t("baht", { amount: formatPrice(to) })}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Who a price change affects (Figma D5b "effect"): warn-soft box with the alert icon. */
export function PriceEffect() {
  const t = useTranslations("admin.packages");
  return (
    <p className="flex items-start gap-2.5 rounded-md bg-warning p-3.5 text-meta text-foreground">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning-foreground" aria-hidden />
      {t("effect")}
    </p>
  );
}
