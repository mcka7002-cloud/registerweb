import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The type scale in globals.css (`text-title`, `text-meta`, …) are font sizes. Without this, tailwind-merge reads
 * them as text colours and `cn("text-title", "text-muted-foreground")` silently drops the size.
 */
export const TYPE_SCALE = ["display", "title", "title-sm", "card-title", "body", "label", "meta", "help"] as const;

const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: [...TYPE_SCALE] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** วันที่ปัจจุบันตามเวลาไทย ในรูป YYYY-MM-DD */
export function todayInBangkok(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
}

export function formatThaiDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("th-TH", { ...opts, timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
}

export function formatBaht(amount: number) {
  return new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

/** Every RPC error code that has Thai text in messages/th/common.json under `errors.<CODE>`. */
export const ERROR_CODES = [
  "FORBIDDEN",
  "NOT_PENDING",
  "REASON_REQUIRED",
  "MEMBERSHIP_REQUIRED",
  "TEMPLATE_INACTIVE",
  "IN_PAST",
  "OUT_OF_WINDOW",
  "TOO_MANY",
  "DUPLICATE",
  "PACKAGE_EXPIRED",
  "NOT_BOOKED",
  "SESSION_UNAVAILABLE",
  "FIELDS_REQUIRED",
  "SLIP_REQUIRED",
  "ORDER_PENDING",
  "TEACHER_NOT_IN_BRANCH",
  "ALREADY_VOID",
  "NOT_TRIAL_BOOKED",
  "VOID_PENDING",
  "NOT_REQUESTED",
  "PACKAGE_IN_USE",
  "BAD_INPUT",
  "ACCOUNT_NOT_FOUND",
  "ALREADY_LINKED",
  "ACCOUNT_LIMIT",
  "UNKNOWN",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Message key for an RpcResult code, falling back to UNKNOWN. Use with the root translator: `t(errorKey(res.code))`. */
export function errorKey(code: string): `errors.${ErrorCode}` {
  return `errors.${(ERROR_CODES as readonly string[]).includes(code) ? (code as ErrorCode) : "UNKNOWN"}`;
}
