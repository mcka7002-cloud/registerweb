"use client";

import { useEffect, useRef } from "react";

/** A request that hangs on a bad connection may not stop the next rounds. */
const TIMEOUT_MS = 8000;

/**
 * Asks again `ms` after each answer, only while the page is visible; at once when it becomes visible. A round that fails is
 * dropped: `ask` decides what stays on screen. Ask Supabase from the browser here, because a server action would use a Worker
 * request every time.
 */
export function usePoll(ask: (signal: AbortSignal) => Promise<void>, ms: number, on = true) {
  const latest = useRef(ask);
  latest.current = ask;

  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | null = null;
    let stopped = false;

    async function round() {
      clearTimeout(timer);
      if (stopped || request || document.visibilityState !== "visible") return;
      const current = new AbortController();
      request = current;
      const limit = setTimeout(() => current.abort(), TIMEOUT_MS);
      try {
        await latest.current(current.signal);
      } catch (err) {
        console.error("[usePoll]", err);
      }
      clearTimeout(limit);
      request = null;
      if (!stopped) timer = setTimeout(round, ms);
    }

    void round();
    document.addEventListener("visibilitychange", round);
    return () => {
      stopped = true;
      clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", round);
    };
  }, [ms, on]);
}
