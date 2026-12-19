"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Calendar, Camera, Check } from "lucide-react";
import { toast } from "sonner";
import { ConfirmReview, type ReviewSection } from "@/components/confirm-review";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn, errorKey, formatThaiDate } from "@/lib/utils";
import { submitRegistration } from "../actions";
import { isAdult } from "../age";
import type { BranchOption } from "../queries";
import { formValues, PHOTO_ACCEPT, PHOTO_MAX_BYTES, photoType, registrationSchema, type RegisterResult, type RegistrationField } from "../schema";
import { AdultContactCard, GuardianCards } from "./contact-cards";
import { TextField, type Invalid } from "./text-field";

const textareaClass =
  "min-h-24 w-full rounded-md border border-input bg-card px-3.5 py-3 text-body outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-[1.5px] aria-invalid:border-primary";

type Gender = "" | "male" | "female";

/** M6 photo row: 72 px sunken circle (camera glyph or the local preview) + "เลือกรูป". The server checks again. */
function PhotoField({ invalid, uploadFailed, resetKey }: { invalid: Invalid; uploadFailed: boolean; resetKey: number }) {
  const t = useTranslations("register");
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [fileName, setFileName] = useState("");
  const [localError, setLocalError] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    setPreview(null);
    setFileName("");
    setLocalError(false);
  }, [resetKey]);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    setPreviewFailed(false);
    if (!file) {
      setPreview(null);
      setFileName("");
      setLocalError(false);
      return;
    }
    if (!photoType(file) || file.size > PHOTO_MAX_BYTES) {
      e.currentTarget.value = "";
      setPreview(null);
      setFileName("");
      setLocalError(true);
      return;
    }
    setLocalError(false);
    setFileName(file.name);
    setPreview(URL.createObjectURL(file));
  }

  function clear() {
    if (inputRef.current) inputRef.current.value = "";
    setPreview(null);
    setFileName("");
    setLocalError(false);
  }

  const showError = localError || invalid.has("photo");
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-3.5">
        <div
          className={cn(
            "flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-muted-foreground",
            showError && "border-[1.5px] border-primary",
          )}
        >
          {preview && !previewFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={preview} alt={t("photo.previewAlt")} className="size-full object-cover" onError={() => setPreviewFailed(true)} />
          ) : (
            <Camera className="size-[26px]" aria-hidden />
          )}
        </div>
        <div className="grid min-w-0 flex-1 justify-items-start gap-1.5">
          <p className="text-label font-medium">{t("fields.photo")}</p>
          <p id="reg-photo-hint" className="text-help text-muted-foreground">
            {previewFailed && fileName ? t("photo.noPreview", { name: fileName }) : t("photo.hint")}
          </p>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="reg-photo" className={cn(buttonVariants({ variant: "outline" }), "min-h-11 cursor-pointer has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40")}>
              {fileName ? t("photo.change") : t("photo.pick")}
              <input
                ref={inputRef}
                id="reg-photo"
                name="photo"
                type="file"
                accept={PHOTO_ACCEPT}
                onChange={onChange}
                aria-invalid={showError || undefined}
                aria-describedby="reg-photo-hint"
                className="sr-only"
              />
            </label>
            {fileName ? (
              <Button type="button" variant="ghost" className="min-h-11" onClick={clear}>
                {t("photo.remove")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {showError ? (
        <p role="alert" className="text-label font-semibold text-primary">
          {uploadFailed && !localError ? t("photo.uploadFailed") : t("fieldErrors.photo")}
        </p>
      ) : null}
    </div>
  );
}

/** M6 consent row: 22 px box (ticked = ink fill + white check), Medium 15 title, 14 px description. */
function ConsentBox({
  name,
  title,
  body,
  required = false,
  error: problem,
  children,
}: {
  name: "pdpa_consent" | "health_consent" | "publish_consent";
  title: string;
  body: string;
  required?: boolean;
  /** shown under the box, which turns red, until it is ticked */
  error?: string;
  children?: React.ReactNode;
}) {
  const [on, setOn] = useState(false);
  const error = on ? undefined : problem;
  const [titleText, optional] = title.split(/ (?=\()/);
  const invalid = error != null;
  return (
    <div className="grid gap-1.5">
      <label className="flex cursor-pointer items-start gap-3 rounded-md has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40">
        <input
          type="checkbox"
          name={name}
          required={required}
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `reg-${name}-error` : undefined}
          className="sr-only"
        />
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-[6px]",
            on ? "bg-foreground text-primary-foreground" : "border-2",
            !on && (invalid ? "border-primary" : "border-subtle-foreground"),
          )}
        >
          {on ? <Check className="size-4" strokeWidth={3} /> : null}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-label font-medium">
            {titleText}
            {/* Goes to the next line as a whole, like the star. */}
            {optional ? <> <span className="inline-block">{optional}</span></> : null}
            {required ? <span aria-hidden>{"\u00a0*"}</span> : null}
          </span>
          <span className="text-meta text-muted-foreground">{body}</span>
        </span>
      </label>
      {children}
      {error ? (
        <p id={`reg-${name}-error`} role="alert" className="text-label font-semibold text-primary">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * M6 · เพิ่มนักเรียน (Figma 187:364, M6d with the health consent under the health note): groups ข้อมูลนักเรียน / ผู้ปกครอง /
 * ทดลองเรียน / ความยินยอม and one red "ส่งใบสมัคร"; on success the parent lands on M6b. A birth date of 20 years ago or more
 * turns ผู้ปกครอง into เบอร์ติดต่อ and the consents into the first person (M6e).
 */
export interface Invite {
  token: string;
  firstName: string;
  lastName: string;
  branch: BranchOption;
}

export function RegistrationForm({ branches, invite }: { branches: BranchOption[]; invite?: Invite }) {
  const t = useTranslations("register");
  const tRoot = useTranslations();
  const router = useRouter();
  const [state, dispatch, pending] = useActionState<RegisterResult | null, FormData>(submitRegistration, null);
  const defaultBranch = invite?.branch.id ?? (branches.length === 1 ? branches[0].id : "");
  const [branchId, setBranchId] = useState(defaultBranch);
  const [gender, setGender] = useState<Gender>("");
  const [birthDate, setBirthDate] = useState("");
  const adult = isAdult(birthDate);

  /** Set by "ส่งใบสมัคร" when every field is right: the form is hidden (not unmounted, the photo stays) and this is sent. */
  const [review, setReview] = useState<{ data: FormData; photoUrl: string | null } | null>(null);
  const [localFields, setLocalFields] = useState<RegistrationField[] | null>(null);
  const invalid = new Set<RegistrationField>(localFields ?? (state && !state.ok && state.fields ? state.fields : []));

  useEffect(() => {
    const url = review?.photoUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [review]);

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      router.push(`/register/sent/${state.data.id}`);
      return;
    }
    setReview(null);
    if (state.code === "INVITE_INVALID") {
      router.refresh();
    } else if (state.code === "INVALID_INPUT") {
      toast.error(t("invalid"));
      document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    } else if (state.code === "UPLOAD_FAILED") {
      toast.error(t("photo.uploadFailed"));
    } else {
      toast.error(tRoot(errorKey(state.code)));
    }
  }, [state, t, tRoot, router, invite]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    // Dispatch manually so React does not reset the form when validation fails.
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const raw = formValues(data);
    const parsed = registrationSchema(raw.birth_date).safeParse(raw);
    if (!parsed.success) {
      setLocalFields([...new Set(parsed.error.issues.map((i) => i.path[0] as RegistrationField))]);
      toast.error(t("invalid"));
      requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setLocalFields(null);
    const photo = data.get("photo");
    setReview({ data, photoUrl: photo instanceof File && photo.size > 0 ? URL.createObjectURL(photo) : null });
    window.scrollTo({ top: 0 });
  }

  function sections({ data, photoUrl }: { data: FormData; photoUrl: string | null }): ReviewSection[] {
    const v = formValues(data);
    const row = (label: string, value: string | undefined): [string, string] => [label, (value ?? "").trim()];
    const yes = (name: string) => (v[name] === "on" ? t("review.agreed") : t("review.notAgreed"));
    const student: [string, string][] = [
      row(t("fields.firstName"), v.first_name),
      row(t("fields.lastName"), v.last_name),
      row(t("fields.firstNameEn"), v.first_name_en),
      row(t("fields.lastNameEn"), v.last_name_en),
      row(t("fields.nickname"), v.nickname),
      row(t("fields.birthDate"), v.birth_date ? formatThaiDate(v.birth_date) : ""),
      row(t("fields.gender"), v.gender === "male" || v.gender === "female" ? t(`gender.${v.gender}`) : ""),
      row(t("fields.heightCm"), v.height_cm),
      row(t("fields.medicalNotes"), v.medical_notes),
    ];
    const contacts: [string, string][] = adult
      ? [
          row(t("fields.ownPhone"), v.phone),
          row(t("fields.emergencyName"), v.emergency_name),
          row(t("fields.emergencyPhone"), v.emergency_phone),
        ]
      : [
          row(t("fields.guardianName"), v.guardian_name),
          row(t("fields.relation"), v.relation),
          row(t("fields.phone1"), [v.phone1, v.phone2, v.phone3].filter(Boolean).join(", ")),
          ...(v.guardian2_name
            ? [row(t("guardian2.title"), `${v.guardian2_name}\n${v.guardian2_relation}\n${v.guardian2_phone}`)]
            : []),
        ];
    const branch = invite?.branch.name ?? branches.find((b) => b.id === v.branch_id)?.name ?? "";
    return [
      {
        title: t("sections.student"),
        rows: student,
        extra: photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob preview
          <img src={photoUrl} alt={t("photo.previewAlt")} className="size-18 rounded-full border object-cover" />
        ) : undefined,
      },
      { title: t(adult ? "sections.contact" : "sections.guardian"), rows: contacts },
      {
        title: t("sections.consent"),
        rows: [
          row(t("fields.branch"), branch),
          row(consentText("healthTitle"), yes("health_consent")),
          row(consentText("pdpaTitle"), yes("pdpa_consent")),
          row(consentText("publishTitle"), yes("publish_consent")),
        ],
      },
    ];
  }

  const fieldError = (name: RegistrationField) => (invalid.has(name) ? t(`fieldErrors.${name}`) : undefined);
  const consentText = (key: "pdpaTitle" | "pdpa" | "healthTitle" | "health" | "publishTitle" | "publish") =>
    t(adult ? `adult.${key}` : `fields.${key}`);
  const group = "gap-4 p-5";
  const groupTitle = "font-sans text-[1.0625rem] font-semibold";

  return (
    <>
    {review ? (
      <ConfirmReview
        title={t("review.title")}
        lead={t("review.lead")}
        sections={sections(review)}
        backLabel={t("review.back")}
        confirmLabel={pending ? t("submitting") : t("review.confirm")}
        pending={pending}
        onBack={() => setReview(null)}
        onConfirm={() => startTransition(() => dispatch(review.data))}
      />
    ) : null}
    <form onSubmit={onSubmit} hidden={!!review} className={cn("flex-1 flex-col gap-4", review ? "hidden" : "flex")} noValidate>
      {invite ? <input type="hidden" name="invite_token" value={invite.token} /> : null}
      <Card className={group}>
        <h2 className={groupTitle}>{t("sections.student")}</h2>
        <PhotoField invalid={invalid} uploadFailed={state?.ok === false && state.code === "UPLOAD_FAILED"} resetKey={0} />
        <TextField invalid={invalid} name="first_name" label={t("fields.firstName")} required autoComplete="off" defaultValue={invite?.firstName} readOnly={!!invite} />
        <TextField invalid={invalid} name="last_name" label={t("fields.lastName")} required autoComplete="off" defaultValue={invite?.lastName} readOnly={!!invite} />
        <TextField invalid={invalid} name="first_name_en" label={t("fields.firstNameEn")} required autoComplete="off" lang="en" />
        <TextField invalid={invalid} name="last_name_en" label={t("fields.lastNameEn")} required autoComplete="off" lang="en" />
        <TextField
          invalid={invalid}
          name="nickname"
          label={t("fields.nickname")}
          placeholder={t("fields.nicknamePlaceholder")}
          autoComplete="off"
        />
        <div className="grid items-start gap-3 min-[360px]:grid-cols-2">
          <TextField
            invalid={invalid}
            name="birth_date"
            label={t("fields.birthDate")}
            type="date"
            required
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
          <Field label={<span id="reg-gender-label">{t("fields.gender")}</span>} error={fieldError("gender")}>
            <input type="hidden" name="gender" value={gender} />
            <Segmented<Gender>
              fill
              aria-labelledby="reg-gender-label"
              value={gender}
              onValueChange={(v) => setGender((g) => (g === v ? "" : v))}
              options={[
                { value: "male", label: t("gender.male") },
                { value: "female", label: t("gender.female") },
              ]}
            />
          </Field>
        </div>
        <TextField
          invalid={invalid}
          name="height_cm"
          label={t("fields.heightCm")}
          type="number"
          inputMode="decimal"
          min={50}
          max={250}
          step="0.1"
        />
        <Field label={t("fields.medicalNotes")} htmlFor="reg-medical_notes" error={fieldError("medical_notes")}>
          <textarea
            id="reg-medical_notes"
            name="medical_notes"
            maxLength={1000}
            className={textareaClass}
            aria-invalid={invalid.has("medical_notes") || undefined}
          />
        </Field>
        <ConsentBox name="health_consent" title={consentText("healthTitle")} body={consentText("health")} error={fieldError("health_consent")} />
      </Card>

      {/* Both stay on the page, so what was typed is still there if the birth date changes back. Disabled = not sent. */}
      <fieldset hidden={adult} disabled={adult} className="flex min-w-0 flex-col gap-4">
        <GuardianCards invalid={invalid} result={state} />
      </fieldset>
      <fieldset hidden={!adult} disabled={!adult} className="min-w-0">
        <AdultContactCard invalid={invalid} />
      </fieldset>

      {invite ? (
        <Card className={group}>
          <h2 className={groupTitle}>{t("fields.branch")}</h2>
          <input type="hidden" name="branch_id" value={invite.branch.id} />
          <p className="text-label">{invite.branch.name}</p>
        </Card>
      ) : (
      <Card className={group}>
        <h2 className={groupTitle}>{t("sections.trial")}</h2>
        <Field label={t("fields.branch")} htmlFor="reg-branch_id" required error={fieldError("branch_id")}>
          <Select name="branch_id" value={branchId} onValueChange={setBranchId}>
            <SelectTrigger id="reg-branch_id" className="w-full bg-card" aria-invalid={invalid.has("branch_id") || undefined}>
              <SelectValue placeholder={t("fields.branchPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <p className="flex items-start gap-2.5 text-meta text-muted-foreground">
          <Calendar className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          {t("fields.trialNote")}
        </p>
      </Card>
      )}

      <Card className={group}>
        <h2 className={groupTitle}>{t("sections.consent")}</h2>
        <ConsentBox
          name="pdpa_consent"
          title={consentText("pdpaTitle")}
          body={consentText("pdpa")}
          required
          error={fieldError("pdpa_consent")}
        >
          {/* Outside the label so tapping the link doesn't tick the box; new tab keeps the half-filled form. */}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener"
            className="ml-[34px] inline-flex min-h-11 w-fit items-center text-meta font-medium text-primary underline underline-offset-4"
          >
            {t("fields.pdpaLink")}
          </a>
        </ConsentBox>
        <ConsentBox name="publish_consent" title={consentText("publishTitle")} body={consentText("publish")} />
      </Card>

      <div className="-mx-5 mt-auto border-t bg-card px-5 pt-3 pb-4">
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? t("submitting") : t("submit")}
        </Button>
      </div>
    </form>
    </>
  );
}
