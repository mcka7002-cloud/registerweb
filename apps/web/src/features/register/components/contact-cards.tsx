"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CircleAlert, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { RegisterResult } from "../schema";
import { TextField, type Invalid } from "./text-field";

const group = "gap-4 p-5";
const groupTitle = "font-sans text-[1.0625rem] font-semibold";
const NONE: Invalid = new Set();

/** Who to reach for a child: one guardian, and "เพิ่มผู้ปกครองคนที่ 2" for a second one (M6f, Figma 337:2131). */
export function GuardianCards({ invalid, result }: { invalid: Invalid; result: RegisterResult | null }) {
  const t = useTranslations("register");
  const [second, setSecond] = useState(false);
  /** The answer on screen when the second block was taken out (undefined = never): its errors are not for a new block. */
  const [removedAt, setRemovedAt] = useState<RegisterResult | null | undefined>(undefined);
  const secondInvalid = removedAt === result ? NONE : invalid;

  return (
    <>
      <Card className={group}>
        <h2 className={groupTitle}>{t("sections.guardian")}</h2>
        <TextField invalid={invalid} name="guardian_name" label={t("fields.guardianName")} required autoComplete="name" />
        <TextField
          invalid={invalid}
          name="relation"
          label={t("fields.relation")}
          required
          placeholder={t("fields.relationPlaceholder")}
          autoComplete="off"
        />
        <TextField invalid={invalid} name="phone1" label={t("fields.phone1")} type="tel" required inputMode="tel" autoComplete="tel" />
        <TextField invalid={invalid} name="phone2" label={t("fields.phone2")} type="tel" inputMode="tel" autoComplete="off" />
        <TextField invalid={invalid} name="phone3" label={t("fields.phone3")} type="tel" inputMode="tel" autoComplete="off" />
        {second ? null : (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-fit"
            autoFocus={removedAt !== undefined}
            onClick={() => setSecond(true)}
          >
            <Plus aria-hidden /> {t("guardian2.add")}
          </Button>
        )}
      </Card>
      {second ? (
        <Card className={group}>
          <h2 className={groupTitle}>{t("guardian2.title")}</h2>
          <TextField invalid={secondInvalid} name="guardian2_name" label={t("fields.guardianName")} required autoFocus autoComplete="off" />
          <TextField
            invalid={secondInvalid}
            name="guardian2_relation"
            label={t("fields.relation")}
            required
            placeholder={t("fields.relationPlaceholder")}
            autoComplete="off"
          />
          <TextField
            invalid={secondInvalid}
            name="guardian2_phone"
            label={t("fields.phone1")}
            type="tel"
            required
            inputMode="tel"
            autoComplete="off"
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-fit"
            onClick={() => {
              setSecond(false);
              setRemovedAt(result);
            }}
          >
            {t("guardian2.remove")}
          </Button>
        </Card>
      ) : null}
    </>
  );
}

/** Who to reach for a student of 20 or older, who signs up without a guardian (M6e, Figma 337:1983). */
export function AdultContactCard({ invalid }: { invalid: Invalid }) {
  const t = useTranslations("register");
  return (
    <Card className={group}>
      <h2 className={groupTitle}>{t("sections.contact")}</h2>
      <p role="status" className="flex items-start gap-2.5 rounded-md bg-warning p-3.5 text-meta">
        <CircleAlert className="mt-px size-5 shrink-0 text-warning-foreground" aria-hidden />
        {/* Two pieces, so a narrow phone breaks the line between them and not inside "ผู้ปกครอง". */}
        <span>
          <span className="inline-block">{t("adult.note")}</span> <span className="inline-block">{t("adult.noteGuardian")}</span>
        </span>
      </p>
      <TextField invalid={invalid} name="phone" label={t("fields.ownPhone")} type="tel" required inputMode="tel" autoComplete="tel" />
      <TextField invalid={invalid} name="emergency_name" label={t("fields.emergencyName")} required autoComplete="off" />
      <TextField
        invalid={invalid}
        name="emergency_phone"
        label={t("fields.emergencyPhone")}
        type="tel"
        required
        inputMode="tel"
        autoComplete="off"
      />
    </Card>
  );
}
