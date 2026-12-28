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

/**
 * "15 พ.ย. 2569 เวลา 21:43 น." (Bangkok) for a timestamp inside a sentence. Tables and lists use the shorter
 * `formatThaiDateTime` of their feature, without น.
 */
export function formatThaiDateTimeText(iso: string): string {
  const at = new Date(iso);
  const date = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(at);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok" }).format(at);
  return `${date} เวลา ${time} น.`;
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
  "HEALTH_CONSENT_REQUIRED",
  "BAD_TRANSFER_DATE",
  "SAME_PERSON",
  "CLASS_TYPE_MISMATCH",
  "CLASS_TYPE_UNAVAILABLE",
  "WEEKLY_LIMIT",
  "PACKAGE_QUEUED",
  "SCHEDULE_BOOKED",
  "CLAIM_INVALID",
  "PDPA_REQUIRED",
  "GUARDIAN_REQUIRED",
  "EMERGENCY_REQUIRED",
  "NOT_LINKED",
  "SAME_BRANCH",
  "PACKAGE_ACTIVE",
  "NOT_WEEKLY",
  "NOT_SINGLE",
  "ALREADY_CHOSEN",
  "WRONG_DAY_COUNT",
  "TIME_OVERLAP",
  "SCHEDULE_UNAVAILABLE",
  "AGE_MISMATCH",
  "FIRST_DATE",
  "FROM_DATE",
  "BODY_REQUIRED",
  "BODY_TOO_LONG",
  "BAD_DATE",
  "ALREADY_DOWN",
  "NOTICE_ENDED",
  "IMPORTANT_EXISTS",
  "NOTE_TOO_LONG",
  "BAD_RESULT",
  "NOT_IN_CLASS",
  "TOO_LONG",
  "BAD_TIME",
  "NO_CHANGE",
  "NO_GUARDIAN",
  "PHONES_REQUIRED",
  "TOO_MANY_PHONES",
  "BAD_PHONE",
  "DUPLICATE_PHONE",
  "TOO_LATE",
  "NOT_ALLOWED",
  "ON_LEAVE",
  "RIGHT_USED",
  "RIGHT_EXPIRED",
  "ALREADY_GRANTED",
  "CLASS_FULL",
  "UNKNOWN",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Message key for an RpcResult code, falling back to UNKNOWN. Use with the root translator: `t(errorKey(res.code))`. */
export function errorKey(code: string): `errors.${ErrorCode}` {
  return `errors.${(ERROR_CODES as readonly string[]).includes(code) ? (code as ErrorCode) : "UNKNOWN"}`;
}

/** A timestamp as its Bangkok date (YYYY-MM-DD) and clock time (HH:MM). */
export function bkkParts(at: string | Date): { date: string; time: string } {
  const d = typeof at === "string" ? new Date(at) : at;
  return {
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d),
    time: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok" }).format(d),
  };
}
