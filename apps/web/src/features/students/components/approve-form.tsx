"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRunAction } from "@/features/admin/use-run-action";
import { isAdult } from "@/features/register/age";
import type { BeltOption } from "@/features/claim/queries";
import type { CarryPackage } from "@/features/import/queries";
import { packageLabel } from "@/lib/class-label";
import { approveRegistration, type CarryInput } from "../actions";
import type { RegistrationPayload } from "../queries";
import { TextField } from "./text-field";

/** Field, input type, required ("adult" = only from 20 years old, who has no guardian to call). */
const STUDENT_FIELDS = [
  ["first_name", "text", true],
  ["last_name", "text", true],
  ["first_name_en", "text", true],
  ["last_name_en", "text", true],
  ["nickname", "text", false],
  ["birth_date", "date", true],
  ["height_cm", "number", false],
  ["weight_kg", "number", false],
  ["uniform_size", "text", false],
  ["medical_notes", "text", false],
  ["phone", "tel", "adult"],
  ["emergency_name", "text", "adult"],
  ["emergency_phone", "tel", "adult"],
] as const;
type FieldKey = (typeof STUDENT_FIELDS)[number][0] | "gender";

interface GuardianForm {
  full_name: string;
  nickname: string;
  relation: string;
  phones: string;
}

const str = (v: unknown) => (v == null ? "" : String(v));
const NO_GENDER = "none";
const NO_PACKAGE = "none";
const EMPTY_CARRY: CarryInput = {
  belt: "0",
  exam_count: "",
  membership_expires_on: "",
  package: "",
  sessions_left: "",
  package_expires_on: "",
};

export function ApproveForm({
  registrationId,
  payload,
  healthConsent,
  recommendedTemplateId = null,
  oldStudent,
}: {
  registrationId: string;
  payload: RegistrationPayload;
  /**
   * Given on the application. Applications from before the health consent can hold a note without it, and
   * `approve_registration` refuses those: the form then sends an empty note and says so.
   */
  healthConsent: boolean;
  /** From the trial assessment; the student page pre-selects it in "ขายแพ็กเกจ" (`?template=`). */
  recommendedTemplateId?: string | null;
  /** From the kiosk's "นักเรียนเดิม": what the child already has is added with the approval. */
  oldStudent?: { belts: BeltOption[]; packages: CarryPackage[] };
}) {
  const t = useTranslations("students");
  const ta = useTranslations("claim.add");
  const tRoot = useTranslations();
  const [carry, setCarry] = useState<CarryInput>(EMPTY_CARRY);
  const [carryErrors, setCarryErrors] = useState<{ field: string; code: string }[]>([]);
  const chosen = oldStudent?.packages.find((p) => p.name === carry.package);
  const setCarryField = (k: keyof CarryInput, v: string) => setCarry((c) => ({ ...c, [k]: v }));
  const router = useRouter();
  const { pending, run } = useRunAction();
  const [fields, setFields] = useState<Record<FieldKey, string>>(() => {
    const init = {} as Record<FieldKey, string>;
    for (const [k] of STUDENT_FIELDS) init[k] = str(payload[k]);
    init.gender = str(payload.gender);
    if (!healthConsent) init.medical_notes = "";
    return init;
  });
  const [guardians, setGuardians] = useState<GuardianForm[]>(() =>
    (payload.guardians ?? []).slice(0, 2).map((g) => ({
      full_name: str(g.full_name),
      nickname: str(g.nickname),
      relation: str(g.relation),
      phones: (g.phones ?? []).join(", "),
    })),
  );

  const [guardianMissing, setGuardianMissing] = useState(false);
  const addGuardianRef = useRef<HTMLButtonElement>(null);

  // From the date in the form: the teacher may correct it here.
  const adult = isAdult(fields.birth_date);
  const noGuardianError = guardianMissing && !adult && guardians.length === 0;
  const noteDropped = !healthConsent && str(payload.medical_notes).trim() !== "";
  const healthHint = noteDropped ? t("review.noteNotKept") : healthConsent ? undefined : t("review.noHealthConsent");

  const setField = (k: FieldKey, v: string) => setFields((f) => ({ ...f, [k]: v }));
  const setGuardian = (i: number, k: keyof GuardianForm, v: string) =>
    setGuardians((gs) => gs.map((g, j) => (j === i ? { ...g, [k]: v } : g)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!adult && guardians.length === 0) {
      setGuardianMissing(true);
      addGuardianRef.current?.focus();
      return;
    }
    setCarryErrors([]);
    // What is not on screen is not sent: no package = nothing left, unlimited = no count.
    const sent = oldStudent && {
      ...carry,
      sessions_left: chosen && chosen.sessions !== null ? carry.sessions_left : "",
      package_expires_on: chosen ? carry.package_expires_on : "",
    };
    run(
      () =>
        approveRegistration({
          registration_id: registrationId,
          student: {
            ...fields,
            guardians: guardians.map((g) => ({
              full_name: g.full_name,
              nickname: g.nickname,
              relation: g.relation,
              phones: g.phones
                .split(/[,\s]+/)
                .map((p) => p.trim())
                .filter(Boolean)
                .slice(0, 3),
            })),
          },
        }, sent),
      (d) => {
        if (d.errors && d.errors.length > 0) {
          setCarryErrors(d.errors);
          toast.error(ta("invalid"));
          return;
        }
        toast.success(t("review.approved", { code: d.code ?? "" }));
        if (noteDropped) toast.warning(t("review.noteDropped"), { duration: 12_000 });
        const query = recommendedTemplateId ? `?template=${encodeURIComponent(recommendedTemplateId)}` : "";
        router.push(`/staff/students/${d.student_id}${query}`);
      },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {STUDENT_FIELDS.map(([k, type, required]) => (
          <TextField
            key={k}
            id={`a-${k}`}
            label={t(`fields.${k}`)}
            type={type}
            required={required === "adult" ? adult : required}
            disabled={k === "medical_notes" && !healthConsent}
            hint={k === "medical_notes" ? healthHint : undefined}
            value={fields[k]}
            onChange={(v) => setField(k, v)}
          />
        ))}
        <div className="grid gap-2">
          <Label>{t("fields.gender")}</Label>
          <Select value={fields.gender || NO_GENDER} onValueChange={(v) => setField("gender", v === NO_GENDER ? "" : v)}>
            <SelectTrigger className="w-full" aria-label={t("fields.gender")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_GENDER}>{t("genders.none")}</SelectItem>
              <SelectItem value="male">{t("genders.male")}</SelectItem>
              <SelectItem value="female">{t("genders.female")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <fieldset className="grid gap-4">
        <legend className="mb-2 font-semibold">{t("review.guardians")}</legend>
        {adult && guardians.length === 0 ? <p className="text-label text-muted-foreground">{t("detail.noGuardiansAdult")}</p> : null}
        {guardians.map((g, i) => (
          <div key={i} className="grid gap-4 rounded-md border p-3 sm:grid-cols-2">
            <div className="flex items-center justify-between sm:col-span-2">
              <span className="text-sm font-medium">{t("review.guardian", { n: i + 1 })}</span>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                onClick={() => setGuardians((gs) => gs.filter((_, j) => j !== i))}
              >
                <Trash2 /> {t("review.removeGuardian")}
              </Button>
            </div>
            <TextField id={`g${i}-name`} label={t("fields.full_name")} required value={g.full_name} onChange={(v) => setGuardian(i, "full_name", v)} />
            <TextField id={`g${i}-nick`} label={t("fields.nickname")} value={g.nickname} onChange={(v) => setGuardian(i, "nickname", v)} />
            <TextField id={`g${i}-rel`} label={t("fields.relation")} required value={g.relation} onChange={(v) => setGuardian(i, "relation", v)} />
            <TextField id={`g${i}-phones`} label={t("review.phones")} required type="tel" value={g.phones} onChange={(v) => setGuardian(i, "phones", v)} />
          </div>
        ))}
        {guardians.length < 2 ? (
          <Button
            ref={addGuardianRef}
            type="button"
            variant="outline"
            className="min-h-11 justify-self-start"
            aria-describedby={noGuardianError ? "a-guardian-error" : undefined}
            onClick={() => setGuardians((gs) => [...gs, { full_name: "", nickname: "", relation: "", phones: "" }])}
          >
            <Plus /> {t("review.addGuardian")}
          </Button>
        ) : null}
        {noGuardianError ? (
          <p id="a-guardian-error" role="alert" className="text-label font-semibold text-primary">
            {t("review.guardianRequired")}
          </p>
        ) : null}
      </fieldset>

      {oldStudent ? (
        <fieldset className="grid gap-4">
          <legend className="mb-2 font-semibold">{ta("carry")}</legend>
          <p className="text-meta text-muted-foreground">{ta("carryHint")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>{ta("fields.belt")}</Label>
              <Select value={carry.belt} onValueChange={(v) => setCarryField("belt", v)}>
                <SelectTrigger className="w-full" aria-label={ta("fields.belt")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {oldStudent.belts.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <TextField id="c-exam" label={ta("fields.exam_count")} type="number" value={carry.exam_count} onChange={(v) => setCarryField("exam_count", v)} />
            <TextField id="c-member" label={ta("fields.membership_expires_on")} type="date" value={carry.membership_expires_on} onChange={(v) => setCarryField("membership_expires_on", v)} />
            <div className="grid gap-2">
              <Label>{ta("fields.package")}</Label>
              <Select value={chosen?.id ?? NO_PACKAGE} onValueChange={(v) => setCarryField("package", oldStudent.packages.find((p) => p.id === v)?.name ?? "")}>
                <SelectTrigger className="w-full" aria-label={ta("fields.package")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PACKAGE}>{ta("noPackage")}</SelectItem>
                  {oldStudent.packages.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {packageLabel(tRoot, p)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {chosen && chosen.sessions !== null ? (
              <TextField id="c-left" label={ta("fields.sessions_left")} type="number" required value={carry.sessions_left} onChange={(v) => setCarryField("sessions_left", v)} />
            ) : null}
            {chosen ? (
              <TextField id="c-pexp" label={ta("fields.package_expires_on")} type="date" value={carry.package_expires_on} onChange={(v) => setCarryField("package_expires_on", v)} />
            ) : null}
          </div>
          {carryErrors.length > 0 ? (
            <ul role="alert" className="grid gap-1 text-label font-semibold text-primary">
              {carryErrors.map((e) => (
                <li key={`${e.field}-${e.code}`}>
                  {ta.has(`errors.${e.field}.${e.code}`)
                    ? `${ta(`fields.${e.field}`)}: ${ta(`errors.${e.field}.${e.code}`, { max: chosen?.sessions ?? 0 })}`
                    : ta("invalid")}
                </li>
              ))}
            </ul>
          ) : null}
        </fieldset>
      ) : null}

      <Button type="submit" disabled={pending} className="min-h-11 justify-self-start">
        <Check /> {t("review.approve")}
      </Button>
    </form>
  );
}
