"use client";

import { useTranslations } from "next-intl";
import { ClaimQr } from "@/features/claim/components/claim-qr";
import { minutesLeft, type KioskClaim } from "../kiosk-claim";
import { useKioskClaim } from "../use-kiosk-claim";

/** K7 · the QR a parent scans, in place of the scan area. The code field stays on the page, so a card still checks in. */
export function ClaimPanel({ claim, onClose }: { claim: KioskClaim; onClose: () => void }) {
  const t = useTranslations("checkin.claim");
  return (
    <div className="flex w-full flex-col gap-7">
      <section
        aria-live="polite"
        className="flex w-full flex-col items-center gap-3 rounded-3xl border-4 border-gold bg-card px-8 py-7 text-center"
      >
        <ClaimQr token={claim.token} alt={t("alt", { name: claim.name })} className="w-full max-w-[340px] p-9" />
        <h2 className="max-w-full text-[32px] leading-[1.35] break-words text-foreground lg:text-display lg:leading-[1.35]">
          {t(claim.adult ? "titleAdult" : "title", { name: claim.name })}
        </h2>
        <p className="text-xl text-muted-foreground">{t("hint")}</p>
      </section>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          // Like the keypad: a tap may not take the focus from the code field, where the scanner types.
          onPointerDown={(e) => e.preventDefault()}
          onClick={onClose}
          className="min-h-[60px] rounded-2xl border-2 border-border bg-card px-8 py-3 text-xl font-semibold text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          {t("close")}
        </button>
        <p className="min-w-0 flex-1 text-lg text-muted-foreground">{t("closesIn", { minutes: minutesLeft(claim, Date.now()) })}</p>
      </div>
    </div>
  );
}

/** For the kiosk on a day without classes, which has no scan area. */
export function ClaimWatcher({ branchId }: { branchId: string }) {
  const { claim, close } = useKioskClaim(branchId);
  return claim ? <ClaimPanel claim={claim} onClose={close} /> : null;
}
