"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { moveFocus, PickerShell, usePickerValue, type PickerProps } from "@/components/ui/picker";
import { HOURS, minuteOptions } from "@/lib/date-time";
import { cn } from "@/lib/utils";

/** A time box with an hour column and a minute column (steps of 5). The value stays `HH:MM`. */
export function TimeField(props: PickerProps) {
  const t = useTranslations("picker");
  const [value, setValue] = usePickerValue(props);
  const [open, setOpen] = React.useState(false);
  const match = /^(\d{2}):(\d{2})/.exec(value);
  const hour = match?.[1];
  const minute = match?.[2];

  const column = (label: string, options: string[], current: string | undefined, fallback: string, pick: (v: string) => void) => (
    <div className="grid gap-1">
      <span aria-hidden className="text-center text-help text-muted-foreground">
        {label}
      </span>
      <div role="group" aria-label={label} onKeyDown={(e) => moveFocus(e, 1)} className="flex h-60 w-20 flex-col gap-1 overflow-y-auto overscroll-contain p-1">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            data-option
            tabIndex={o === (current ?? fallback) ? 0 : -1}
            aria-pressed={o === current}
            onClick={() => pick(o)}
            className={cn(
              "h-11 shrink-0 rounded-md text-body tabular-nums outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/40",
              o === current && "bg-primary font-semibold text-primary-foreground hover:bg-primary-press",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <PickerShell
      field={props}
      value={value}
      text={match ? `${hour}:${minute}` : ""}
      placeholder={t("timePlaceholder")}
      icon={<Clock />}
      panelLabel={t("time")}
      open={open}
      onOpenChange={setOpen}
      onOpenFocus={(panel) => {
        const active = [...panel.querySelectorAll<HTMLElement>("[data-option][tabindex='0']")];
        active.forEach((el) => el.scrollIntoView({ block: "center" }));
        active[0]?.focus({ preventScroll: true });
      }}
    >
      <div className="grid gap-2">
        <div className="flex justify-center gap-2">
          {column(t("hour"), HOURS, hour, "12", (h) => setValue(`${h}:${minute ?? "00"}`))}
          {column(t("minute"), minuteOptions(minute), minute, "00", (m) => setValue(`${hour ?? "12"}:${m}`))}
        </div>
        <div className="flex justify-between border-t pt-2">
          {props.required || !match ? (
            <span />
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={() => {
                setValue("");
                setOpen(false);
              }}
            >
              {t("clear")}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" className="min-h-11 text-primary" onClick={() => setOpen(false)}>
            {t("done")}
          </Button>
        </div>
      </div>
    </PickerShell>
  );
}
