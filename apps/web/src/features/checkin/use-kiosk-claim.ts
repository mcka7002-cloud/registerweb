"use client";

import { useCallback, useRef, useState } from "react";
import { hideClaim } from "@/features/claim/actions";
import { usePoll } from "@/features/claim/use-poll";
import { createBrowserClient } from "@/lib/supabase/client";
import { afterAnswer, afterFailure, claimKey, readKioskClaim, type KioskClaim, type ShownClaim } from "./kiosk-claim";

const POLL_MS = 5000;

/** The QR a teacher of the branch has just opened for a parent, and "ปิด QR". Asked from the browser, so it uses no Worker requests. */
export function useKioskClaim(branchId: string): { claim: KioskClaim | null; close: () => void } {
  const [shown, setShown] = useState<ShownClaim | null>(null);
  const closed = useRef<string | null>(null);

  usePoll(async (signal) => {
    const { data, error } = await createBrowserClient().rpc("kiosk_claim", { p_branch: branchId }).abortSignal(signal);
    if (error) setShown((s) => afterFailure(s, Date.now()));
    else setShown(afterAnswer(readKioskClaim(data), closed.current, Date.now()));
  }, POLL_MS);

  const claim = shown?.claim ?? null;
  const close = useCallback(() => {
    if (!claim) return;
    // Gone from this iPad at once, also without internet; the server takes it off the branch's other iPads.
    closed.current = claimKey(claim);
    setShown(null);
    hideClaim(claim.student_id).catch((err) => console.error("[useKioskClaim] hide failed", err));
  }, [claim]);

  return { claim, close };
}
