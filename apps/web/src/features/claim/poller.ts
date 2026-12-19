/** A request that hangs on a bad connection may not stop the next rounds. */
export const TIMEOUT_MS = 8000;

/**
 * Asks again `ms` after each answer, only while `visible()`. `wake()` asks now; when a request is already running, one more
 * round follows it, so news that arrived during the request is not lost. A round that fails is dropped.
 */
export function createPoller(ask: (signal: AbortSignal) => Promise<void>, ms: number, visible: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | null = null;
  let again = false;
  let stopped = false;

  async function wake() {
    if (request) {
      again = true;
      return;
    }
    clearTimeout(timer);
    if (stopped || !visible()) return;
    const current = new AbortController();
    request = current;
    const limit = setTimeout(() => current.abort(), TIMEOUT_MS);
    try {
      await ask(current.signal);
    } catch (err) {
      console.error("[usePoll]", err);
    }
    clearTimeout(limit);
    request = null;
    if (stopped) return;
    if (again) {
      again = false;
      void wake();
    } else timer = setTimeout(wake, ms);
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    request?.abort();
  }

  return { wake, stop };
}
