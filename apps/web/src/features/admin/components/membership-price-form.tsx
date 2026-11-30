"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveMembershipPrices } from "../actions";
import { useRunAction } from "../use-run-action";
import { PriceChange, PriceEffect } from "./price-change";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";

type Prices = { membership_new: number; membership_renewal: number };

/**
 * "แก้ไขราคา" on the membership card (Figma D5): edit both yearly prices, then confirm the change (old → new, all
 * branches, what it affects — the D5b pattern) before the existing `saveMembershipPrices` runs.
 */
export function MembershipPriceDialog({ initial }: { initial: Prices }) {
  const t = useTranslations("admin.packages");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [newPrice, setNewPrice] = useState(String(initial.membership_new));
  const [renewal, setRenewal] = useState(String(initial.membership_renewal));
  const { pending, run } = useRunAction();

  const next: Prices = { membership_new: Number(newPrice), membership_renewal: Number(renewal) };
  const changed = next.membership_new !== initial.membership_new || next.membership_renewal !== initial.membership_renewal;

  function onOpenChange(value: boolean) {
    if (value) {
      setNewPrice(String(initial.membership_new));
      setRenewal(String(initial.membership_renewal));
      setStep("form");
    }
    setOpen(value);
  }

  function save() {
    run(
      () => saveMembershipPrices(next),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (changed) setStep("confirm");
    else setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">{t("editPrices")}</Button>
      </DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        {step === "confirm" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle className={DIALOG_TITLE_CLASS}>{t("membershipPriceTitle")}</DialogTitle>
            </DialogHeader>
            <p className="text-meta font-semibold">{t("membershipScope")}</p>
            {next.membership_new !== initial.membership_new ? (
              <PriceChange label={t("membershipNewShort")} from={initial.membership_new} to={next.membership_new} />
            ) : null}
            {next.membership_renewal !== initial.membership_renewal ? (
              <PriceChange label={t("membershipRenewalShort")} from={initial.membership_renewal} to={next.membership_renewal} />
            ) : null}
            <PriceEffect />
            <DialogFooter className="gap-3">
              <Button type="button" variant="secondary" size="lg" onClick={() => setStep("form")}>
                {tc("actions.cancel")}
              </Button>
              <Button type="submit" size="lg" disabled={pending}>
                {t("saveNewPrice")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={submitForm} className="grid gap-4">
            <DialogHeader>
              <DialogTitle className={DIALOG_TITLE_CLASS}>{t("membershipTitle")}</DialogTitle>
            </DialogHeader>
            <p className="text-meta text-muted-foreground">{t("membershipHint")}</p>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field label={t("membershipNew")} htmlFor="m-new">
                <Input
                  id="m-new"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                />
              </Field>
              <Field label={t("membershipRenewal")} htmlFor="m-renew">
                <Input
                  id="m-renew"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  required
                  value={renewal}
                  onChange={(e) => setRenewal(e.target.value)}
                />
              </Field>
            </div>
            <DialogFooter className="gap-3">
              <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
                {tc("actions.cancel")}
              </Button>
              <Button type="submit" size="lg" disabled={pending}>
                {tc("actions.save")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
