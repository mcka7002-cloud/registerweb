"use client";

import { Delete } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

const KEY =
  "flex h-16 min-w-0 items-center justify-center rounded-[18px] outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/40";
const NUMBER_KEY = cn(KEY, "border border-border bg-card font-heading text-[34px] leading-[1.35] text-foreground active:bg-muted");

/**
 * On-screen number pad (Figma K1 "Keypad"): keys are 64 px high. `pointerdown` is cancelled so a tap never takes
 * focus from the code field, which is where a Bluetooth scanner types. The gold key submits the surrounding form.
 */
export function Keypad({ onDigit, onDelete, disabled }: { onDigit: (d: string) => void; onDelete: () => void; disabled?: boolean }) {
  const t = useTranslations("checkin.scan");
  const keep = (e: React.PointerEvent) => e.preventDefault();
  return (
    <div role="group" aria-label={t("keypad")} className="grid w-full grid-cols-3 gap-2.5">
      {DIGITS.map((d) => (
        <button key={d} type="button" className={NUMBER_KEY} onPointerDown={keep} onClick={() => onDigit(d)}>
          {d}
        </button>
      ))}
      <button type="button" aria-label={t("delete")} className={NUMBER_KEY} onPointerDown={keep} onClick={onDelete}>
        <Delete className="size-[30px]" strokeWidth={2} absoluteStrokeWidth aria-hidden />
      </button>
      <button type="button" className={NUMBER_KEY} onPointerDown={keep} onClick={() => onDigit("0")}>
        0
      </button>
      <button
        type="submit"
        disabled={disabled}
        onPointerDown={keep}
        className={cn(KEY, "bg-gold font-heading text-[22px] leading-[1.35] text-foreground active:brightness-95 disabled:opacity-60")}
      >
        {t("submit")}
      </button>
    </div>
  );
}
