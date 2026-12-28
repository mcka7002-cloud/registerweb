"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Phone view of the week: a row of days, and the classes of the chosen one. */
export function DaySwitcher({
  days,
  initial,
  label,
}: {
  days: { key: string; weekday: string; day: string; content: React.ReactNode }[];
  initial: string;
  label: string;
}) {
  const [chosen, setChosen] = useState(initial);
  const current = days.find((d) => d.key === chosen) ?? days[0];
  return (
    <div className="grid gap-3">
      <div role="radiogroup" aria-label={label} className="grid grid-cols-7 gap-1">
        {days.map((d) => (
          <button
            key={d.key}
            type="button"
            role="radio"
            aria-checked={d.key === current.key}
            onClick={() => setChosen(d.key)}
            className={cn(
              "grid min-h-14 place-items-center rounded-md border py-1 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
              d.key === current.key ? "border-primary bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            <span className="text-help">{d.weekday}</span>
            <span className="text-label font-semibold tabular-nums">{d.day}</span>
          </button>
        ))}
      </div>
      {current.content}
    </div>
  );
}
