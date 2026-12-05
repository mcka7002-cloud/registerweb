"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Info, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { errorKey } from "@/lib/utils";
import { useFocusInvalid } from "@/features/injury/use-focus-invalid";
import { updateMyPhones } from "../actions";
import { formatPhone, phoneFieldErrors, type PhoneProblem } from "../phone";

const MAX_PHONES = 3;

/**
 * M10 numbers (Figma 344:2414): up to three, the first is the main number; remove (x), "เพิ่มเบอร์", save →
 * `update_my_phones`. A refusal shows next to the field it is about; anything else above the button.
 */
export function PhoneForm({ phones }: { phones: string[] }) {
  const t = useTranslations("contact");
  const tr = useTranslations();
  const router = useRouter();
  const nextKey = useRef(phones.length + 1);
  const [entries, setEntries] = useState(() =>
    (phones.length > 0 ? phones : [""]).map((p, n) => ({ key: n, value: p ? formatPhone(p) : "" })),
  );
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const [errors, setErrors] = useState<Map<number, PhoneProblem>>(new Map());
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [refusals, setRefusals] = useState(0);
  const formRef = useFocusInvalid<HTMLFormElement>(refusals);

  function clearErrors() {
    setErrors(new Map());
    setFormError(null);
  }

  function setValue(key: number, value: string) {
    setEntries((es) => es.map((e) => (e.key === key ? { ...e, value } : e)));
    clearErrors();
  }

  function add() {
    const key = nextKey.current++;
    setEntries((es) => [...es, { key, value: "" }]);
    setFocusKey(key);
    clearErrors();
  }

  function remove(key: number) {
    setEntries((es) => es.filter((e) => e.key !== key));
    clearErrors();
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    clearErrors();
    const values = entries.map((x) => x.value);
    startTransition(async () => {
      const res = await updateMyPhones({ phones: values });
      if (res.ok) {
        toast.success(t("saved"));
        router.refresh();
        return;
      }
      const fieldErrors = phoneFieldErrors(res.code, values);
      if (fieldErrors.size > 0) {
        setErrors(fieldErrors);
        setRefusals((n) => n + 1);
      } else setFormError(tr(errorKey(res.code)));
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4">
      {entries.map((e, n) => {
        const id = `phone-${e.key}`;
        const problem = errors.get(n);
        return (
          <Field
            key={e.key}
            label={n === 0 ? t("mainLabel", { n: n + 1 }) : t("phoneLabel", { n: n + 1 })}
            htmlFor={id}
            error={problem ? t(`errors.${problem}`) : undefined}
          >
            <div className="relative">
              <Input
                id={id}
                type="tel"
                inputMode="tel"
                autoComplete={n === 0 ? "tel" : "off"}
                value={e.value}
                maxLength={20}
                autoFocus={focusKey === e.key}
                onChange={(ev) => setValue(e.key, ev.target.value)}
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? `${id}-error` : undefined}
                className={n > 0 ? "pr-12 tabular-nums" : "tabular-nums"}
              />
              {n > 0 ? (
                <button
                  type="button"
                  onClick={() => remove(e.key)}
                  aria-label={t("remove", { n: n + 1 })}
                  className="absolute inset-y-0 right-0.5 my-auto flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                >
                  <X className="size-5" aria-hidden />
                </button>
              ) : null}
            </div>
          </Field>
        );
      })}

      {entries.length < MAX_PHONES ? (
        <Button type="button" variant="ghost" onClick={add} className="-ml-2 min-h-11 w-fit text-label text-primary hover:text-primary">
          <Plus className="size-5" aria-hidden /> {t("add")}
        </Button>
      ) : (
        <p className="text-help text-muted-foreground">{t("full", { max: MAX_PHONES })}</p>
      )}

      <div className="flex gap-3 rounded-md bg-muted px-4 py-3 text-meta text-muted-foreground">
        <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
        <div className="grid gap-1">
          <p>{t("noteSeen")}</p>
          <p>{t("noteBranch")}</p>
        </div>
      </div>

      {formError ? (
        <p role="alert" className="rounded-md bg-primary-soft px-4 py-3 text-label font-semibold text-primary">
          {formError}
        </p>
      ) : null}

      <StickyActionBar>
        <Button type="submit" size="lg" disabled={pending}>
          {tr("actions.save")}
        </Button>
      </StickyActionBar>
    </form>
  );
}
