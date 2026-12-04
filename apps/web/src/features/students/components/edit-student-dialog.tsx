"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { isAdult } from "@/features/register/age";
import { updateStudent, type UpdateStudentInput } from "../actions";
import type { Guardian } from "../queries";
import { TextField } from "./text-field";

type Key = keyof UpdateStudentInput["fields"];

const FIELDS: [Key, string, boolean][] = [
  ["first_name", "text", true],
  ["last_name", "text", true],
  ["first_name_en", "text", false],
  ["last_name_en", "text", false],
  ["nickname", "text", false],
  ["uniform_size", "text", false],
  ["height_cm", "number", false],
  ["weight_kg", "number", false],
  ["medical_notes", "text", false],
  ["phone", "tel", false],
  ["emergency_name", "text", false],
  ["emergency_phone", "tel", false],
];

/** `guardians` and `birth_date` are only shown: no function changes a guardian yet. */
export type EditableStudent = Record<Key, string | number | null> & { birth_date: string; guardians: Guardian[] };

const toForm = (s: EditableStudent) =>
  Object.fromEntries(FIELDS.map(([k]) => [k, s[k] == null ? "" : String(s[k])])) as Record<Key, string>;

export function EditStudentDialog({
  studentId,
  student,
  healthConsent,
}: {
  studentId: string;
  student: EditableStudent;
  /** Without it the health note cannot be changed (`update_student` refuses it too). */
  healthConsent: boolean;
}) {
  const t = useTranslations("students");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => toForm(student));
  const { pending, run } = useRunAction();

  function onOpenChange(next: boolean) {
    if (next) setForm(toForm(student));
    setOpen(next);
  }

  /** Why a box is closed, or that an emptied English name comes back (`update_student` ignores empty names). */
  function hintFor(k: Key): string | undefined {
    if (k === "medical_notes" && !healthConsent) return t("detail.noHealthConsent");
    if ((k === "first_name_en" || k === "last_name_en") && student[k] && form[k].trim() === "") {
      return t("detail.keepsName", { name: student[k] });
    }
    return undefined;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const { medical_notes, ...rest } = form;
    run(
      () => updateStudent({ student_id: studentId, fields: healthConsent ? { ...rest, medical_notes } : rest }),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11 sm:min-h-10">
          <Pencil /> {t("detail.edit")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("detail.editTitle")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(([k, type, required]) => (
              <TextField
                key={k}
                id={`e-${k}`}
                label={t(`fields.${k}`)}
                type={type}
                required={required}
                disabled={k === "medical_notes" && !healthConsent}
                hint={hintFor(k)}
                value={form[k]}
                onChange={(v) => setForm((f) => ({ ...f, [k]: v }))}
              />
            ))}
          </div>
          <section className="grid gap-1 rounded-md border p-3" aria-labelledby="e-guardians">
            <h3 id="e-guardians" className="font-sans text-label font-semibold">
              {t("detail.guardians")}
            </h3>
            {student.guardians.map((g, i) => (
              <p key={i} className="text-label break-words">
                {[`${g.full_name}${g.nickname ? ` (${g.nickname})` : ""}`, g.relation, g.phones.join(", ")].filter(Boolean).join(" · ")}
              </p>
            ))}
            <p className="text-meta text-muted-foreground">
              {t(
                student.guardians.length > 0
                  ? "detail.guardiansReadOnly"
                  : isAdult(student.birth_date)
                    ? "detail.noGuardiansAdult"
                    : "detail.noGuardians",
              )}
            </p>
          </section>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {tc("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
