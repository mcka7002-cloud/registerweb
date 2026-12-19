"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { hideClaim } from "@/features/claim/actions";
import { usePoll } from "@/features/claim/use-poll";
import { createBrowserClient } from "@/lib/supabase/client";
import { afterAnswer, afterFailure, claimKey, readKioskClaim, type KioskClaim, type ShownClaim } from "./kiosk-claim";

/** Only a backup for a lost signal: the database says when the branch's QR changes. */
const BACKUP_MS = 60_000;

/** The QR a teacher of the branch has just opened for a parent, and "ปิด QR". Asked from the browser, so it uses no Worker requests. */
export function useKioskClaim(branchId: string): { claim: KioskClaim | null; close: () => void } {
  const [shown, setShown] = useState<ShownClaim | null>(null);
  const closed = useRef<string | null>(null);

  const ask = usePoll(async (signal) => {
    const { data, error } = await createBrowserClient().rpc("kiosk_claim", { p_branch: branchId }).abortSignal(signal);
    if (error) setShown((s) => afterFailure(s, Date.now()));
    else setShown(afterAnswer(readKioskClaim(data), closed.current, Date.now()));
  }, BACKUP_MS);

  // The signal carries no data (migration 20261219000002). SUBSCRIBED also comes after a reconnect: ask for what was missed.
  useEffect(() => {
    const supabase = createBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let left = false;
    void (async () => {
      await supabase.realtime.setAuth(); // a private channel needs the signed-in user's token
      if (left) return;
      channel = supabase
        .channel(`kiosk-claim:${branchId}`, { config: { private: true } })
        .on("broadcast", { event: "changed" }, ask)
        .subscribe((status, err) => {
          if (status === "SUBSCRIBED") ask();
          else if (err) console.error("[useKioskClaim] channel", status, err);
        });
    })();
    return () => {
      left = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [branchId, ask]);

  const claim = shown?.claim ?? null;
  const showUntil = claim?.show_until;

  // Nothing changes in the database when the display time ends, so ask at that moment.
  useEffect(() => {
    if (!showUntil) return;
    const wait = Date.parse(showUntil) - Date.now();
    if (wait <= 0) return;
    const id = setTimeout(ask, wait + 1000);
    return () => clearTimeout(id);
  }, [showUntil, ask]);

  const close = useCallback(() => {
    if (!claim) return;
    // Gone from this iPad at once, also without internet; the server takes it off the branch's other iPads.
    closed.current = claimKey(claim);
    setShown(null);
    hideClaim(claim.student_id).catch((err) => console.error("[useKioskClaim] hide failed", err));
  }, [claim]);

  return { claim, close };
}
