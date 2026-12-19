"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { ConfirmReview, type ReviewSection } from "@/components/confirm-review";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ErrorBox } from "@/features/portal/components/screen-parts";
import { cn, errorKey } from "@/lib/utils";
import { claimStudent } from "../actions";
import { CLAIM_FIELDS, claimDetails, type ClaimField, type ClaimInfo } from "../details";

const GROUP = "gap-4 p-5";
const GROUP_TITLE = "font-sans text-card-title font-semibold";
type ConsentField = "pdpa" | "health" | "publish";

/** Consent row of M6/M8: 22 px box (ticked = ink fill + white check), Medium 15 title, 14 px text. */
function ConsentBox({
  name,
  title,
  body,
  required = false,
  error,
  onTick,
  children,
}: {
  name: ConsentField;
  title: string;
  body: string;
  required?: boolean;
  error?: string;
  onTick: () => void;
  children?: React.ReactNode;
}) {
  const [on, setOn] = useState(false);
  return (
    <div className="grid gap-1.5">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40">
        <input
          type="checkbox"
          name={name}
          required={required}
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked);
            onTick();
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `claim-${name}-error` : undefined}
          className="sr-only"
        />
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-[6px]",
            on ? "bg-foreground text-primary-foreground" : "border-2",
            !on && (error ? "border-primary" : "border-subtle-foreground"),
          )}
        >
          {on ? <Check className="size-4" strokeWidth={3} /> : null}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-label font-medium">
            {title}
            {required ? <span aria-hidden> *</span> : null}
          </span>
          <span className="text-meta text-muted-foreground">{body}</span>
        </span>
      </label>
      {children}
      {error ? (
        <p id={`claim-${name}-error`} role="alert" className="text-label font-semibold text-primary">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * M8 · what the school does not know yet about the child of the QR, then `claim_student`. Asks only what `claim_info` says is
 * missing; an adult student fills in an own number and an emergency contact instead of a guardian. A refusal keeps what was
 * typed. The consent texts are the ones of the application form, stored with the same version.
 */
export function ClaimForm({ token, info }: { token: string; info: ClaimInfo }) {
  const t = useTranslations("claim.link");
  const tRoot = useTranslations();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [wrong, setWrong] = useState<ReadonlySet<ClaimField>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /** Set by the submit button when every field is right; the form stays on the page, hidden. */
  const [review, setReview] = useState<FormData | null>(null);

  /** The consent texts of the application form (features/register/consent.ts); an adult reads them in the first person. */
  const consent = (key: "pdpaTitle" | "pdpa" | "healthTitle" | "health" | "publishTitle" | "publish") =>
    tRoot(info.adult ? `register.adult.${key}` : `register.fields.${key}`);
  const textFor = (code: string) => (t.has(`errors.${code}`) ? t(`errors.${code}`) : tRoot(errorKey(code)));

  function refuse(code: string, fields: ClaimField[]) {
    setWrong(new Set(fields));
    setProblem(code === "INVALID_INPUT" ? null : code);
    if (code === "INVALID_INPUT") toast.error(t("invalid"));
    if (fields.length > 0) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    const parsed = claimDetails(values(data), info);
    if (!parsed.ok) {
      refuse("INVALID_INPUT", parsed.fields);
      return;
    }
    setWrong(new Set());
    setProblem(null);
    setReview(data);
    window.scrollTo({ top: 0 });
  }

  function send(data: FormData) {
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof claimStudent>>;
      try {
        res = await claimStudent(token, data);
      } catch (err) {
        console.error("[ClaimForm]", err);
        setReview(null);
        refuse("NETWORK", []);
        return;
      }
      if (res.ok) {
        toast.dismiss();
        toast.success(t("done", { name: info.nickname ?? info.name }));
        // replace: the link is used up, so "back" must not return to it
        router.replace(`/portal?s=${res.studentId}`);
        return;
      }
      if (res.code === "CLAIM_INVALID") {
        // Used or expired while this form was open: the page itself now says so (M8b).
        router.refresh();
        return;
      }
      setReview(null);
      refuse(res.code, res.fields);
    });
  }

  const values = (data: FormData) => {
    const raw: Partial<Record<ClaimField, string>> = {};
    for (const f of CLAIM_FIELDS) {
      const value = data.get(f);
      if (typeof value === "string") raw[f] = value.trim();
    }
    return raw;
  };

  function sections(data: FormData): ReviewSection[] {
    const v = values(data);
    const row = (name: ClaimField, label = t(`fields.${name}`)): [string, string] => [label, v[name] ?? ""];
    const agreed = (name: ConsentField) => (v[name] === "on" ? tRoot("register.review.agreed") : tRoot("register.review.notAgreed"));
    const student: [string, string][] = [
      [t("reviewName"), info.name],
      ...(info.needs_names ? [row("first_name_en"), row("last_name_en")] : []),
      ...(info.nickname ? [] : [row("nickname")]),
      ...(info.needs_consent ? [row("medical_notes")] : []),
    ];
    const contacts: [string, string][] = info.adult
      ? [row("phone", t("fields.phoneAdult")), row("emergency_name"), row("emergency_phone")]
      : [row("guardian_name"), row("relation"), row("phone")];
    return [
      { title: t(info.adult ? "studentAdult" : "student"), rows: student },
      { title: t(info.adult ? "contact" : "you"), rows: contacts },
      ...(info.needs_consent
        ? [
            {
              title: t("consent"),
              rows: [
                [consent("healthTitle"), agreed("health")],
                [consent("pdpaTitle"), agreed("pdpa")],
                [consent("publishTitle"), agreed("publish")],
              ] as [string, string][],
            },
          ]
        : []),
    ];
  }

  function clear(name: ClaimField) {
    if (!wrong.has(name)) return;
    const next = new Set(wrong);
    next.delete(name);
    setWrong(next);
  }

  const errorOf = (name: ClaimField) => (wrong.has(name) ? t(`fieldErrors.${name}`) : undefined);
  const field = (
    name: Exclude<ClaimField, ConsentField>,
    { label, required = true, ...input }: { label?: string; required?: boolean } & Omit<React.ComponentProps<"input">, "name"> = {},
  ) => {
    const id = `claim-${name}`;
    const error = errorOf(name);
    return (
      <Field label={label ?? t(`fields.${name}`)} htmlFor={id} required={required} error={error}>
        <Input
          id={id}
          name={name}
          required={required}
          placeholder={t.has(`placeholders.${name}`) ? t(`placeholders.${name}`) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={() => clear(name)}
          autoComplete="off"
          {...input}
        />
      </Field>
    );
  };
  const tel = { type: "tel", inputMode: "tel", maxLength: 20 } as const;
  const asksStudent = info.needs_names || !info.nickname || info.needs_consent;

  return (
    <>
    {review ? (
      <ConfirmReview
        title={tRoot("register.review.title")}
        lead={tRoot("register.review.lead")}
        sections={sections(review)}
        backLabel={tRoot("register.review.back")}
        confirmLabel={pending ? t("submitting") : tRoot("register.review.confirm")}
        pending={pending}
        onBack={() => setReview(null)}
        onConfirm={() => send(review)}
      />
    ) : null}
    <form ref={formRef} onSubmit={submit} hidden={!!review} className={cn("flex-1 flex-col gap-4", review ? "hidden" : "flex")} noValidate>
      {asksStudent ? (
        <Card className={GROUP}>
          <h2 className={GROUP_TITLE}>{t(info.adult ? "studentAdult" : "student")}</h2>
          {info.needs_names ? (
            <>
              {field("first_name_en", { lang: "en", maxLength: 100 })}
              {field("last_name_en", { lang: "en", maxLength: 100 })}
            </>
          ) : null}
          {info.nickname ? null : field("nickname", { required: false, maxLength: 50 })}
          {info.needs_consent ? (
            <>
              {field("medical_notes", { required: false, maxLength: 1000 })}
              <ConsentBox
                name="health"
                title={consent("healthTitle")}
                body={consent("health")}
                error={errorOf("health")}
                onTick={() => clear("health")}
              />
            </>
          ) : null}
        </Card>
      ) : null}

      <Card className={GROUP}>
        <h2 className={GROUP_TITLE}>{t(info.adult ? "contact" : "you")}</h2>
        {info.adult ? (
          <>
            {field("phone", { ...tel, label: t("fields.phoneAdult"), autoComplete: "tel" })}
            {field("emergency_name", { maxLength: 200 })}
            {field("emergency_phone", tel)}
          </>
        ) : (
          <>
            {field("guardian_name", { maxLength: 200, autoComplete: "name" })}
            {field("relation", { maxLength: 50 })}
            {field("phone", { ...tel, autoComplete: "tel" })}
          </>
        )}
      </Card>

      {info.needs_consent ? (
        <Card className={GROUP}>
          <h2 className={GROUP_TITLE}>{t("consent")}</h2>
          <ConsentBox
            name="pdpa"
            title={consent("pdpaTitle")}
            body={consent("pdpa")}
            required
            error={errorOf("pdpa")}
            onTick={() => clear("pdpa")}
          >
            {/* Outside the label so tapping the link doesn't tick the box; new tab keeps the half-filled form. */}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener"
              className="ml-[34px] inline-flex min-h-11 w-fit items-center text-meta font-medium text-primary underline underline-offset-4"
            >
              {tRoot("register.fields.pdpaLink")}
            </a>
          </ConsentBox>
          <ConsentBox
            name="publish"
            title={consent("publishTitle")}
            body={consent("publish")}
            error={errorOf("publish")}
            onTick={() => clear("publish")}
          />
        </Card>
      ) : null}

      <div className="sticky bottom-0 z-30 -mx-5 mt-auto grid gap-3 border-t bg-card px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {problem ? (
          <ErrorBox
            title={t("failed")}
            body={
              <>
                {textFor(problem)}
                {problem === "ALREADY_LINKED" ? (
                  <Link href="/portal" className="flex min-h-11 w-fit items-center font-semibold text-primary underline underline-offset-4">
                    {t("toPortal")}
                  </Link>
                ) : null}
              </>
            }
          />
        ) : null}
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? t("submitting") : t("submit")}
        </Button>
      </div>
    </form>
    </>
  );
}
