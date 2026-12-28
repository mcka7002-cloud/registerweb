"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { makeupOptions, type MakeupOption } from "../actions";
import { OptionList } from "./option-list";

/** Staff book the make-up class for the family (answer 31). */
export function BookMakeupDialog({ rightId }: { rightId: string }) {
  const t = useTranslations("makeup");
  const { pending, run } = useRunAction();
  const [options, setOptions] = useState<MakeupOption[] | null>(null);
  return (
    <>
      <Button variant="outline" size="lg" disabled={pending} onClick={() => run(() => makeupOptions(rightId), setOptions)}>
        {t("bookFor")}
      </Button>
      <Dialog open={options !== null} onOpenChange={(open) => !open && setOptions(null)}>
        {options ? (
          <DialogContent className="max-h-[85dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("bookFor")}</DialogTitle>
              <DialogDescription>{t("chooseHint")}</DialogDescription>
            </DialogHeader>
            <OptionList rightId={rightId} options={options} staff onBooked={() => setOptions(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
