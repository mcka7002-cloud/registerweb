"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CLASS_TYPES } from "@registerweb/domain";
import { requireRole } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { createClient } from "@/lib/supabase/server";
import { taxBranchCodeProblem } from "./tax-id";
import { INVALID_INPUT, writeResult } from "./write-result";

const uuid = z.guid();
const optText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

// ---------- branches + branch_settings ----------
const branchSchema = z.object({
  id: uuid.nullable(),
  code: z.string().trim().min(1).max(10).toUpperCase(),
  name: z.string().trim().min(1),
  address: optText,
  tax_id: optText,
  legal_name: optText,
  tax_branch_code: optText.refine((v) => taxBranchCodeProblem(v) === null),
  vat_enabled: z.boolean(),
  vat_inclusive: z.boolean(),
  vat_rate: z.number().min(0).max(100),
  // PromptPay: mobile number (10 digits) or tax id (13 digits), digits only
  promptpay_id: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .refine((v) => v === "" || /^(\d{10}|\d{13})$/.test(v))
    .transform((v) => v || null),
  bank_account: optText,
  old_student_kiosk_enabled: z.boolean(),
});
export type BranchInput = z.input<typeof branchSchema>;

export async function saveBranch(input: BranchInput): Promise<RpcResult<{ id: string }>> {
  await requireRole("admin");
  const parsed = branchSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const { id, vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account, old_student_kiosk_enabled, ...branch } = parsed.data;
  const supabase = await createClient();

  let branchId = id;
  if (branchId) {
    const { error } = await supabase.from("branches").update(branch).eq("id", branchId);
    if (error) return writeResult(error, { id: branchId });
  } else {
    const { data, error } = await supabase.from("branches").insert(branch).select("id").single();
    if (error || !data) return writeResult(error, { id: "" });
    branchId = data.id;
  }

  const { error } = await supabase
    .from("branch_settings")
    .upsert({
      branch_id: branchId,
      vat_enabled,
      vat_inclusive,
      vat_rate,
      promptpay_id,
      bank_account,
      old_student_kiosk_enabled,
      updated_at: new Date().toISOString(),
    });
  revalidatePath("/admin/branches");
  return writeResult(error, { id: branchId });
}

// ---------- class_schedules ----------
const time = z.string().regex(/^\d{2}:\d{2}$/);
const age = z.number().int().min(0).max(99).nullable();
const scheduleKind = {
  class_type: z.enum(CLASS_TYPES),
  age_min: age,
  age_max: age,
  capacity: z.number().int().positive().nullable(),
};
const agesInOrder = (s: { age_min: number | null; age_max: number | null }) => s.age_min === null || s.age_max === null || s.age_min <= s.age_max;
const scheduleSchema = z
  .object({
    branch_id: uuid,
    weekday: z.number().int().min(0).max(6),
    starts_at: time,
    ends_at: time,
    ...scheduleKind,
  })
  .refine((s) => s.ends_at > s.starts_at)
  .refine(agesInOrder);
export type ScheduleInput = z.input<typeof scheduleSchema>;
const scheduleKindSchema = z.object({ id: uuid, ...scheduleKind }).refine(agesInOrder);
export type ScheduleKindInput = z.input<typeof scheduleKindSchema>;

export async function addSchedule(input: ScheduleInput): Promise<RpcResult<{ created: number }>> {
  await requireRole("admin");
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const s = parsed.data;
  const res = await callRpc<{ created: number }>("add_class_schedule", {
    p_branch: s.branch_id,
    p_weekday: s.weekday,
    p_starts: s.starts_at,
    p_ends: s.ends_at,
    p_class_type: s.class_type,
    p_age_min: s.age_min,
    p_age_max: s.age_max,
    p_capacity: s.capacity,
  });
  if (res.ok) revalidatePath("/admin/schedule");
  return res;
}

/**
 * Class type, age group and size of a weekly class. Classes already made from it follow from today on; the database refuses
 * a type that somebody's booking cannot use (`SCHEDULE_BOOKED`).
 */
export async function updateScheduleKind(input: ScheduleKindInput): Promise<RpcResult<null>> {
  await requireRole("admin");
  const parsed = scheduleKindSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("class_schedules").update(row).eq("id", id);
  revalidatePath("/admin/schedule");
  return writeResult(error, null);
}

/** Turning a weekly class off closes its future classes that nobody booked; `kept` = classes still open because of bookings. */
export async function setScheduleActive(id: string, isActive: boolean): Promise<RpcResult<{ created: number; kept: number }>> {
  await requireRole("admin");
  if (!uuid.safeParse(id).success) return INVALID_INPUT;
  const res = await callRpc<{ created: number; kept: number }>("set_class_schedule_active", { p_schedule: id, p_active: isActive });
  if (res.ok) revalidatePath("/admin/schedule");
  return res;
}

// ---------- one class of one day ----------
const overrideSchema = z
  .object({ id: uuid, starts_at: time, ends_at: time, ...scheduleKind })
  .refine((s) => s.ends_at > s.starts_at)
  .refine(agesInOrder);
export type OverrideInput = z.input<typeof overrideSchema>;

export interface NotifyResult {
  notified: number;
  /** Booked children with no parent account: nobody is told about them. */
  no_account: string[];
}

export async function overrideSession(input: OverrideInput): Promise<RpcResult<NotifyResult>> {
  await requireRole("admin");
  const parsed = overrideSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const s = parsed.data;
  const res = await callRpc<NotifyResult>("override_class_session", {
    p_session: s.id,
    p_starts: s.starts_at,
    p_ends: s.ends_at,
    p_class_type: s.class_type,
    p_age_min: s.age_min,
    p_age_max: s.age_max,
    p_capacity: s.capacity,
  });
  if (res.ok) revalidatePath("/admin/schedule");
  return res;
}

export async function revertSession(id: string): Promise<RpcResult<NotifyResult>> {
  await requireRole("admin");
  if (!uuid.safeParse(id).success) return INVALID_INPUT;
  const res = await callRpc<NotifyResult>("revert_class_session", { p_session: id });
  if (res.ok) revalidatePath("/admin/schedule");
  return res;
}

// ---------- package_templates ----------
const templateSchema = z
  .object({
    id: uuid.nullable(),
    branch_id: uuid.nullable(),
    name: z.string().trim().min(1),
    class_types: z.array(z.enum(CLASS_TYPES)).min(1).transform((v) => CLASS_TYPES.filter((x) => v.includes(x))),
    price: z.number().min(0),
    list_price: z.number().min(0).nullable(),
    sessions: z.number().int().positive().nullable(),
    weekly_limit: z.number().int().positive().nullable(),
    duration_days: z.number().int().positive(),
    makeup_allowed: z.number().int().min(0),
    sort_order: z.number().int(),
    is_active: z.boolean(),
  })
  .refine((t) => t.list_price === null || t.list_price > t.price);
export type TemplateInput = z.input<typeof templateSchema>;

export async function saveTemplate(input: TemplateInput): Promise<RpcResult<null>> {
  await requireRole("admin");
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("package_templates").update(row).eq("id", id)
    : await supabase.from("package_templates").insert(row);
  revalidatePath("/admin/packages");
  return writeResult(error, null);
}

export async function setTemplateActive(id: string, isActive: boolean): Promise<RpcResult<null>> {
  await requireRole("admin");
  if (!uuid.safeParse(id).success) return INVALID_INPUT;
  const supabase = await createClient();
  const { error } = await supabase.from("package_templates").update({ is_active: isActive }).eq("id", id);
  revalidatePath("/admin/packages");
  return writeResult(error, null);
}

// ---------- price_settings (membership, all branches) ----------
const membershipSchema = z.object({
  membership_new: z.number().min(0),
  membership_renewal: z.number().min(0),
});
export type MembershipPriceInput = z.input<typeof membershipSchema>;

export async function saveMembershipPrices(input: MembershipPriceInput): Promise<RpcResult<null>> {
  await requireRole("admin");
  const parsed = membershipSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const supabase = await createClient();

  for (const key of ["membership_new", "membership_renewal"] as const) {
    const amount = parsed.data[key];
    const { data: existing, error: readError } = await supabase
      .from("price_settings")
      .select("id")
      .is("branch_id", null)
      .eq("key", key)
      .maybeSingle();
    if (readError) return writeResult(readError, null);
    const { error } = existing
      ? await supabase.from("price_settings").update({ amount }).eq("id", existing.id)
      : await supabase.from("price_settings").insert({ branch_id: null, key, amount });
    if (error) return writeResult(error, null);
  }
  revalidatePath("/admin/packages");
  return { ok: true, data: null };
}

// ---------- profiles.role + profile_branches ----------
const BRANCH_ROLES: string[] = ["teacher", "kiosk"];
const userSchema = z.object({
  profile_id: uuid,
  role: z.enum(["admin", "teacher", "customer", "kiosk"]),
  branch_ids: z.array(uuid),
});
export type UserAccessInput = z.input<typeof userSchema>;

export async function saveUserAccess(input: UserAccessInput): Promise<RpcResult<null>> {
  const me = await requireRole("admin");
  const parsed = userSchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const { profile_id, role } = parsed.data;
  // Nobody changes their own role (the database trigger enforces it too).
  if (profile_id === me.id && role !== me.role) return { ok: false, code: "FORBIDDEN" };
  // Only teachers and kiosks are tied to branches; admins see all, customers none.
  const branch_ids = BRANCH_ROLES.includes(role) ? parsed.data.branch_ids : [];

  const supabase = await createClient();
  const { error: roleError } = await supabase.from("profiles").update({ role }).eq("id", profile_id);
  if (roleError) return writeResult(roleError, null);

  const { data: current, error: readError } = await supabase
    .from("profile_branches")
    .select("branch_id")
    .eq("profile_id", profile_id);
  if (readError) return writeResult(readError, null);

  const have = new Set((current ?? []).map((r) => r.branch_id));
  const want = new Set(branch_ids);
  const toRemove = [...have].filter((b) => !want.has(b));
  const toAdd = [...want].filter((b) => !have.has(b));

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from("profile_branches")
      .delete()
      .eq("profile_id", profile_id)
      .in("branch_id", toRemove);
    if (error) return writeResult(error, null);
  }
  if (toAdd.length > 0) {
    const { error } = await supabase
      .from("profile_branches")
      .insert(toAdd.map((branch_id) => ({ profile_id, branch_id })));
    if (error) return writeResult(error, null);
  }
  revalidatePath("/admin/users");
  return { ok: true, data: null };
}

// ---------- holidays ----------
const holidaySchema = z.object({
  dates: z.array(z.iso.date()).min(1).max(366),
  branch_id: uuid.nullable(),
  name: z.string().trim().max(100),
});
export type HolidayInput = z.input<typeof holidaySchema>;

export interface HolidayTrial {
  name: string;
  date: string;
  branch: string;
}

export interface HolidayEffect {
  classes: number;
  bookings: number;
  /** Make-up rights the closed bookings get: one a day per child, none for unlimited packages. */
  rights: number;
  trials: HolidayTrial[];
}

export async function previewHolidays(input: HolidayInput): Promise<RpcResult<HolidayEffect & { days: number; children: number }>> {
  await requireRole("admin");
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  return callRpc("preview_holidays", { p_dates: parsed.data.dates, p_branch: parsed.data.branch_id });
}

export async function addHolidays(
  input: HolidayInput,
): Promise<RpcResult<HolidayEffect & { added: number; notified: number; no_account: string[] }>> {
  await requireRole("admin");
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) return INVALID_INPUT;
  const res = await callRpc<HolidayEffect & { added: number; notified: number; no_account: string[] }>("add_holidays", {
    p_dates: parsed.data.dates,
    p_branch: parsed.data.branch_id,
    p_name: parsed.data.name,
  });
  if (res.ok) revalidatePath("/admin/holidays");
  if (res.ok) revalidatePath("/admin/schedule");
  return res;
}

export interface HolidayRemoval {
  restored: number;
  not_restored: string[];
  /** Already chose a make-up class: the closed one stays off. */
  kept: string[];
  /** Could not be rebooked, the make-up right is still open. */
  right_left: string[];
}

export async function removeHoliday(id: string): Promise<RpcResult<HolidayRemoval>> {
  await requireRole("admin");
  if (!uuid.safeParse(id).success) return INVALID_INPUT;
  const res = await callRpc<HolidayRemoval>("remove_holiday", { p_id: id });
  if (res.ok) revalidatePath("/admin/holidays");
  if (res.ok) revalidatePath("/admin/schedule");
  return res;
}
