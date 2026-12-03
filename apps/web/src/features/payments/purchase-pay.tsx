"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatBaht } from "@/lib/utils";
import { accountNumberIn } from "./purchase-helpers";

/** Step 2 panels (M4 PromptPay QR, M4b bank transfer). */

async function copyText(text: string, done: string, failed: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error(failed);
  }
}

/**
 * Saves the server-rendered QR (an SVG data URL) as a PNG the bank app can scan from the photo library: share sheet
 * on phones that can share files, a download elsewhere.
 */
async function saveQrPng(svgDataUrl: string, fileName: string): Promise<void> {
  const img = new Image();
  img.src = svgDataUrl;
  await img.decode();
  const size = 720;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.fillStyle = "white"; // quiet zone stays white in the saved photo
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("toBlob failed");
  const file = new File([blob], fileName, { type: "image/png" });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      // NotAllowedError (gesture expired) and others: fall back to a download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PromptPayPanel({ qr, promptpayId, total }: { qr: string | null; promptpayId: string; total: number }) {
  const t = useTranslations("payments.buy");
  const amount = formatBaht(total);

  async function onSave() {
    if (!qr) return;
    try {
      await saveQrPng(qr, `promptpay-${total.toFixed(2)}.png`);
    } catch (err) {
      console.error("[saveQr]", err);
      toast.error(t("qrSaveFailed"));
    }
  }

  return (
    <div className="grid justify-items-center gap-3">
      {qr ? (
        <div className="rounded-2xl border bg-card p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- server-rendered SVG data URL */}
          <img src={qr} alt={t("qrAlt", { amount })} width={200} height={200} className="size-[200px]" />
        </div>
      ) : null}
      {qr ? <p className="text-center text-meta text-muted-foreground">{t("qrHint", { amount })}</p> : null}
      <p className="flex flex-wrap items-baseline justify-center gap-2">
        <span className="text-meta text-muted-foreground">{t("promptpayId")}</span>
        <span className="text-label font-semibold tabular-nums">{promptpayId}</span>
      </p>
      {qr ? (
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={onSave}>
          {t("qrSave")}
        </Button>
      ) : null}
    </div>
  );
}

function CopyRow({ label, value, copy }: { label: string; value: React.ReactNode; copy: string }) {
  const t = useTranslations("payments.buy");
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid min-w-0 flex-1">
        <span className="text-meta text-muted-foreground">{label}</span>
        <span className="text-[1.0625rem] font-semibold break-words whitespace-pre-line">{value}</span>
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        aria-label={`${t("copy")} ${label}`}
        onClick={() => copyText(copy, t("copied"), t("copyFailed"))}
      >
        {t("copy")}
      </Button>
    </div>
  );
}

export function TransferPanel({ bankAccount, total }: { bankAccount: string; total: number }) {
  const t = useTranslations("payments.buy");
  return (
    <div className="grid gap-3.5">
      <CopyRow label={t("bankAccount")} value={bankAccount} copy={accountNumberIn(bankAccount) ?? bankAccount} />
      <CopyRow label={t("toPay")} value={t("amount", { amount: formatBaht(total) })} copy={total.toFixed(2)} />
      <p className="text-meta text-muted-foreground">{t("transferHint")}</p>
    </div>
  );
}
