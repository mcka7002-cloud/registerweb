/**
 * The local test panel (`/dev`) works only under `next dev` with the test login on. Its route files are named
 * `*.dev.tsx` / `*.dev.ts`, which only `next dev` treats as routes (next.config.ts), so a production build has no
 * `/dev` at all; this check is the second guard.
 */
export function devToolsEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_LOGIN === "1";
}
