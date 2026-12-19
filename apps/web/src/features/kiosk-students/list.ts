export interface KioskStudent {
  id: string;
  first_name: string;
  last_name: string;
  used: boolean;
  expires_at: string;
  /** Only while the QR still works. */
  token: string | null;
}

export interface KioskStudentList {
  enabled: boolean;
  items: KioskStudent[];
}

/** The answer of `kiosk_students`, or null if it is something else. */
export function readList(answer: unknown): KioskStudentList | null {
  const a = answer as Partial<KioskStudentList> | null;
  return typeof a === "object" && a !== null && typeof a.enabled === "boolean" && Array.isArray(a.items)
    ? (a as KioskStudentList)
    : null;
}

export type StudentState = "used" | "expired" | "waiting";

export function stateOf(s: KioskStudent, now: number): StudentState {
  if (s.used) return "used";
  return s.token && Date.parse(s.expires_at) > now ? "waiting" : "expired";
}

/** The link in the QR. `openExternalBrowser=1` makes LINE open the phone's browser, where Google sign-in works. */
export const applyUrl = (origin: string, token: string) => `${origin}/apply/${token}?openExternalBrowser=1`;
