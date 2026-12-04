"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { claimPath } from "../details";

/** The link in the QR, on the address this page is open at. Browser only. */
export const claimUrl = (token: string) => window.location.origin + claimPath(token);

/** QR of `<origin>/claim/<token>`, drawn in the browser (same library as the student card and PromptPay): the kiosk asks no server for it. */
export function ClaimQr({ token, alt, className }: { token: string; alt: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    (async () => {
      const { default: QRCode } = await import("qrcode");
      const svg = await QRCode.toString(claimUrl(token), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      if (!stale) setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
    })().catch((err) => console.error("[ClaimQr]", err));
    return () => {
      stale = true;
    };
  }, [token]);

  return (
    <div className={cn("aspect-square rounded-[18px] border bg-card", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL made here
        <img src={src} alt={alt} className="size-full" />
      ) : (
        <div className="size-full rounded-md bg-muted" />
      )}
    </div>
  );
}
