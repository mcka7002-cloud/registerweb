"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ageFits, ageOn, type ClassType } from "@registerweb/domain";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunAction } from "@/features/admin/use-run-action";
import { classTypesText, sessionKind } from "@/lib/class-label";
import { bookSessions } from "../actions";
import type { SessionOption, StudentBooking } from "../queries";
import { ClassPicker } from "./class-picker";

export interface BookablePackage {
  id: string;
  branch_id: string;
  name: string;
  /** null = unlimited, which may also take several classes a day */
  remaining: number | null;
  class_types: ClassType[];
  weekly_limit: number | null;
  expires_on: string | null;
  duration_days: number;
  must_start_by: string;
  /** An older package of the same class type must be used first. */
  waiting: boolean;
}

/**
 * Figma D3c (calendar since MVP3b.4): the classes the package can book on a month calendar, one by one or repeating
 * weekly, several a day. The rules shown here (class type, overlap, week, older package first) are checked again by
 * `book_sessions`; age is only a mark, staff may cross age groups.
 */
export function BookSessionsDialog({
  studentId,
  birthDate,
  today,
  packages,
  sessionsByBranch,
  bookings,
}: {
  studentId: string;
  birthDate: string;
  today: string;
  /** The package in use first. */
  packages: BookablePackage[];
  sessionsByBranch: Record<string, SessionOption[]>;
  /** From Monday of this week on. */
  bookings: StudentBooking[];
}) {
  const t = useTranslations("booking");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const { pending, run } = useRunAction();

  const pkg = packages.find((p) => p.id === packageId);
  const age = ageOn(birthDate, today);
  const slots = (pkg ? (sessionsByBranch[pkg.branch_id] ?? []) : [])
    .filter((s) => pkg!.class_types.includes(s.class_type))
    .map((s) => ({ ...s, kind: sessionKind(tc, s), note: ageFits(age, s.age_min, s.age_max) ? undefined : t("outOfAge") }));
  // every booking blocks its own time; only this package's (not make-ups) count in the weekly limit
  const booked = bookings.map((b) => ({ ...b, counts: b.student_package_id === packageId && !b.is_makeup }));
  const held = bookings.filter((b) => b.student_package_id === packageId && b.status === "booked").length;
  const left = pkg?.remaining == null ? null : Math.max(0, pkg.remaining - held);

  function onOpenChange(next: boolean) {
    if (next) {
      setPackageId((id) => (packages.some((p) => p.id === id) ? id : (packages[0]?.id ?? "")));
      setSelected([]);
    }
    setOpen(next);
  }

  function submit() {
    if (!pkg || selected.length === 0) return;
    run(
      () => bookSessions({ student_id: studentId, package_id: pkg.id, session_ids: selected }),
      (d) => {
        toast.success(t("booked", { count: d.booked }));
        setOpen(false);
      },
    );
  }

  const rules = pkg ? [t("overlapRule"), t("onlyTypes", { types: classTypesText(tc, pkg.class_types) })] : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          {t("book")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{t("bookTitle")}</DialogTitle>
          <DialogDescription>{t("bookHint")}</DialogDescription>
        </DialogHeader>
        {packages.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noPackages")}</p>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              <Label>{t("pickPackage")}</Label>
              <Select
                value={packageId}
                onValueChange={(v) => {
                  setPackageId(v);
                  setSelected([]);
                }}
              >
                <SelectTrigger className="w-full" aria-label={t("pickPackage")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {packages.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {p.waiting ? tc("package.waiting") : p.remaining == null ? t("unlimited") : t("remaining", { count: p.remaining })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-meta text-muted-foreground">{rules.join(" · ")}</p>
              {pkg?.waiting ? (
                <p className="rounded-md bg-warning px-4 py-3 text-meta text-warning-foreground">{t("waitingNote")}</p>
              ) : null}
            </div>
            {slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noSessions")}</p>
            ) : (
              <ClassPicker
                key={pkg?.id}
                today={today}
                slots={slots}
                booked={booked}
                left={left}
                weeklyLimit={pkg?.weekly_limit ?? null}
                bookedCount={held}
                window={pkg && { expires_on: pkg.expires_on, duration_days: pkg.duration_days, must_start_by: pkg.must_start_by }}
                picked={selected}
                onChange={setSelected}
              />
            )}
          </>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button type="button" disabled={pending || !pkg || selected.length === 0} onClick={submit}>
            {t("submit", { count: selected.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
