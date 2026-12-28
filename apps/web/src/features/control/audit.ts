import type { Database } from "@/lib/database.types";
import { todayInBangkok } from "@/lib/utils";

/** Every `audit_logs.action` the migrations write; each has a Thai label at `control.audit.actions.<action>`. */
export const AUDIT_ACTIONS = [
  "checkin",
  "void_checkin",
  "approve",
  "reject",
  "update",
  "generate_sessions",
  "set_session_teachers",
  "sell_package",
  "request_purchase",
  "approve_slip",
  "reject_slip",
  "book",
  "cancel",
  "book_trial",
  "record_trial",
  "request_void",
  "reject_void",
  "void_document",
  "import_students",
  "link_parent",
  "create_setting",
  "update_setting",
  "delete_setting",
  "set_consent",
  "export_sales",
  "add_old_student",
  "open_claim",
  "add_kiosk_student",
  "renew_kiosk_student",
  "delete_kiosk_student",
  "submit_kiosk_registration",
  "claim_student",
  "unlink_parent",
  "move_student",
  "choose_regular",
  "change_regular",
  "post_notice",
  "take_down_notice",
  "record_injury",
  "edit_injury",
  "add_class_schedule",
  "set_class_schedule",
  "override_class_session",
  "revert_class_session",
  "add_holiday",
  "remove_holiday",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Tables with the `audit_direct_write` trigger (docs/mvp2.2/contracts.md); each has a Thai label at `control.audit.tables.<table>`. */
export const AUDIT_TABLES = [
  "belt_ranks",
  "branch_settings",
  "branches",
  "class_schedules",
  "class_sessions",
  "competition_results",
  "competitions",
  "exam_rounds",
  "exam_topics",
  "holidays",
  "package_templates",
  "payroll_runs",
  "posts",
  "price_settings",
  "product_variants",
  "products",
  "profile_branches",
  "profiles",
  "promotions",
  "review_queue",
  "teacher_days",
  "teachers",
  "transactions",
  "uniform_sizes",
] as const;

/** Columns nobody types in: never shown and never counted. */
export const TECHNICAL_COLUMNS = ["id", "created_at", "updated_at"] as const;

/** How a stored value is written on screen. `limit` and `scope` have a meaning when empty (ไม่จำกัด, ทุกสาขา); `private` never shows one. */
export type ValueKind =
  | "text"
  | "money"
  | "percent"
  | "yesNo"
  | "time"
  | "weekday"
  | "role"
  | "branch"
  | "scope"
  | "person"
  | "price"
  | "language"
  | "limit"
  | "classType"
  | "classTypes"
  | "private";

type Tables = Database["public"]["Tables"];
/** Every column of a table, so a column added by a later migration does not compile until it has a label. */
type AllColumns<T extends keyof Tables> = Record<Exclude<keyof Tables[T]["Row"], (typeof TECHNICAL_COLUMNS)[number]>, ValueKind>;

/**
 * Tables with a screen: every column in the order shown, each with a Thai label at `control.audit.columns.<table>.<column>`.
 * Columns of the other tables are only counted. `students` lists what `update_student` can change.
 */
export const AUDIT_COLUMNS = {
  branches: {
    name: "text",
    legal_name: "text",
    tax_id: "text",
    tax_branch_code: "text",
    address: "text",
    code: "text",
    open_hours: "private",
  } satisfies AllColumns<"branches">,
  branch_settings: {
    branch_id: "branch",
    vat_enabled: "yesNo",
    vat_inclusive: "yesNo",
    vat_rate: "percent",
    promptpay_id: "text",
    bank_account: "text",
    old_student_kiosk_enabled: "yesNo",
  } satisfies AllColumns<"branch_settings">,
  package_templates: {
    name: "text",
    class_types: "classTypes",
    price: "money",
    list_price: "money",
    sessions: "limit",
    weekly_limit: "limit",
    duration_days: "text",
    makeup_allowed: "text",
    branch_id: "scope",
    is_active: "yesNo",
    sort_order: "text",
  } satisfies AllColumns<"package_templates">,
  price_settings: { key: "price", amount: "money", branch_id: "scope" } satisfies AllColumns<"price_settings">,
  class_schedules: {
    branch_id: "branch",
    weekday: "weekday",
    starts_at: "time",
    ends_at: "time",
    class_type: "classType",
    age_min: "limit",
    age_max: "limit",
    capacity: "limit",
    is_active: "yesNo",
  } satisfies AllColumns<"class_schedules">,
  profiles: {
    role: "role",
    full_name: "text",
    email: "text",
    locale: "language",
    line_user_id: "private",
    notify_channels: "private",
  } satisfies AllColumns<"profiles">,
  profile_branches: { profile_id: "person", branch_id: "branch" } satisfies AllColumns<"profile_branches">,
  students: {
    nickname: "text",
    first_name: "text",
    last_name: "text",
    first_name_en: "text",
    last_name_en: "text",
    height_cm: "text",
    weight_kg: "text",
    uniform_size: "text",
    medical_notes: "private",
    phone: "private",
    emergency_name: "private",
    emergency_phone: "private",
  } satisfies Partial<AllColumns<"students">>,
};

/** `data` keys of the other actions shown in the details column (in this order); ids are left out. */
export const AUDIT_FIELDS = [
  "doc_no",
  "total",
  "method",
  "source",
  "code",
  "sessions",
  "whole_schedule",
  "teachers",
  "trial_at",
  "attended",
  "created",
  "carried",
  "package",
  "sessions_left",
  "package_expires_on",
  "exam_count",
  "membership_expires_on",
  "from",
  "to",
  "from_branch",
  "to_branch",
  "moved_packages",
  "cancelled",
  "wrong_person",
  "with_membership",
  "packages",
  "transferred_on",
  "paid_on",
  "kind",
  "granted",
  "by",
  "month",
  "rows",
  "request_reason",
  "reason",
  "note",
] as const;
export type AuditField = (typeof AUDIT_FIELDS)[number];

export const AUDIT_PAGE_SIZE = 50;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuditFilters {
  from: string; // YYYY-MM-DD, Bangkok
  to: string; // YYYY-MM-DD, Bangkok (inclusive)
  branch: string | null;
  action: AuditAction | null;
  page: number; // 1-based
}

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Reads the URL search params; defaults to the last 7 days (Bangkok) and page 1. Bad values fall back. */
export function parseAuditFilters(sp: Record<string, string | string[] | undefined>, now: Date = new Date()): AuditFilters {
  const get = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v.trim() : "";
  };
  const today = todayInBangkok(now);
  const to = DATE.test(get("to")) ? get("to") : today;
  const from = DATE.test(get("from")) ? get("from") : addDays(to, -6);
  const branch = UUID.test(get("branch")) ? get("branch") : null;
  const action = (AUDIT_ACTIONS as readonly string[]).includes(get("action")) ? (get("action") as AuditAction) : null;
  const page = Math.max(1, Math.min(10000, Number.parseInt(get("page"), 10) || 1));
  return { from, to, branch, action, page };
}

/** Bangkok day range → [start, end) timestamps with offset. */
export function bangkokRange(from: string, to: string): { gte: string; lt: string } {
  return { gte: `${from}T00:00:00+07:00`, lt: `${addDays(to, 1)}T00:00:00+07:00` };
}

/** Query string for a filter set (page 1 is left out). */
export function auditHref(f: AuditFilters, page: number): string {
  const q = new URLSearchParams({ from: f.from, to: f.to });
  if (f.branch) q.set("branch", f.branch);
  if (f.action) q.set("action", f.action);
  if (page > 1) q.set("page", String(page));
  return `/admin/audit?${q.toString()}`;
}
