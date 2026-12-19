"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export interface ReviewSection {
  title: string;
  /** label, value; a row with an empty value shows "–". */
  rows: [string, string][];
  /** e.g. the chosen photo */
  extra?: React.ReactNode;
}

/** ตรวจสอบข้อมูลก่อนส่ง: what was typed, with "กลับไปแก้ไข" and "ยืนยันส่ง". The form stays on the page, hidden. */
export function ConfirmReview({
  title,
  lead,
  sections,
  backLabel,
  confirmLabel,
  pending,
  onBack,
  onConfirm,
}: {
  title: string;
  lead: string;
  sections: ReviewSection[];
  backLabel: string;
  confirmLabel: string;
  pending: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  // Once, so the screen reader starts here and a later re-render does not pull the focus back.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section aria-labelledby="review-title" className="flex flex-1 flex-col gap-4">
      <div className="grid gap-1">
        <h2
          id="review-title"
          tabIndex={-1}
          ref={heading}
          className="font-heading text-2xl font-medium outline-none"
        >
          {title}
        </h2>
        <p className="text-meta text-muted-foreground">{lead}</p>
      </div>
      {sections.map((s) => (
        <Card key={s.title} className="gap-3 p-5">
          <h3 className="font-sans text-[1.0625rem] font-semibold">{s.title}</h3>
          {s.extra}
          <dl className="grid gap-2">
            {s.rows.map(([label, value]) => (
              <div key={label} className="flex items-start gap-3 text-label">
                <dt className="min-w-0 flex-1 text-muted-foreground">{label}</dt>
                <dd className="max-w-[60%] text-right font-medium break-words whitespace-pre-line">{value || "–"}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ))}
      <div className="sticky bottom-0 z-30 -mx-5 mt-auto grid grid-cols-2 gap-3 border-t bg-card px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button type="button" variant="outline" size="lg" onClick={onBack} disabled={pending}>
          {backLabel}
        </Button>
        <Button type="button" size="lg" onClick={onConfirm} disabled={pending}>
          {confirmLabel}
        </Button>
      </div>
    </section>
  );
}
