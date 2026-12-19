"use client";

import { useCallback, useEffect, useRef } from "react";
import { createPoller } from "./poller";

/**
 * Asks again `ms` after each answer, only while the page is visible; at once when it becomes visible or when the returned
 * function is called. A round that fails is dropped: `ask` decides what stays on screen. Ask Supabase from the browser here,
 * because a server action would use a Worker request every time.
 */
export function usePoll(ask: (signal: AbortSignal) => Promise<void>, ms: number, on = true) {
  const latest = useRef(ask);
  latest.current = ask;
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!on) return;
    const poller = createPoller((signal) => latest.current(signal), ms, () => document.visibilityState === "visible");
    const wake = () => void poller.wake();
    wakeRef.current = wake;
    wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      wakeRef.current = () => {};
      poller.stop();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [ms, on]);

  return useCallback(() => wakeRef.current(), []);
}
