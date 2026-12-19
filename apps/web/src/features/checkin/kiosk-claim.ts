/** The QR for a parent that the iPad must show now, as `kiosk_claim` returns it (K7). */
export interface KioskClaim {
  student_id: string;
  token: string;
  /** Nickname, else first name. */
  name: string;
  /** 20 or older: scans it for themselves, not a parent. */
  adult?: boolean;
  show_until: string;
}

export interface ShownClaim {
  claim: KioskClaim;
  /** When the server last said to show it, on this iPad's clock. */
  seenAt: number;
}

/** `open_student_claim` shows a QR for 10 minutes. */
const SHOW_MS = 10 * 60_000;
/** A clock that is wrong may not close a QR that the server confirmed this short ago. */
const FRESH_MS = 75_000; // longer than the 60 s backup check

export function readKioskClaim(answer: unknown): KioskClaim | null {
  const a = answer as Partial<Record<keyof KioskClaim, unknown>> | null;
  if (typeof a !== "object" || a === null) return null;
  const ok = [a.student_id, a.token, a.name, a.show_until].every((v) => typeof v === "string");
  return ok ? (a as KioskClaim) : null;
}

/** One showing of a QR: opening the same QR again is a new one. */
export const claimKey = (c: KioskClaim) => `${c.token} ${c.show_until}`;

/** The server answered: it decides. `closed` is the showing that was closed on this iPad. */
export function afterAnswer(claim: KioskClaim | null, closed: string | null, now: number): ShownClaim | null {
  return claim && claimKey(claim) !== closed ? { claim, seenAt: now } : null;
}

/** No answer (no internet): nothing changes on screen, except that the QR still goes away in the end. */
export function afterFailure(shown: ShownClaim | null, now: number): ShownClaim | null {
  if (!shown) return null;
  const silent = now - shown.seenAt;
  const over = silent >= SHOW_MS || (now >= Date.parse(shown.claim.show_until) && silent >= FRESH_MS);
  return over ? null : shown;
}

/** "ปิดเองใน 8 นาที": 1 to 10, also when the iPad's clock is wrong. */
export function minutesLeft(claim: KioskClaim, now: number): number {
  return Math.min(10, Math.max(1, Math.ceil((Date.parse(claim.show_until) - now) / 60_000)));
}
