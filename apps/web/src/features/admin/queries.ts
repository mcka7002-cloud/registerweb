import type { ClassType } from "@registerweb/domain";
import type { ClassKind } from "@/lib/class-label";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/auth";

export interface BranchRow {
  id: string;
  code: string;
  name: string;
  address: string | null;
  tax_id: string | null;
  legal_name: string | null;
  /** Revenue Department branch code, 5 digits; 00000 = head office. */
  tax_branch_code: string | null;
  vat_enabled: boolean;
  vat_inclusive: boolean;
  vat_rate: number;
  promptpay_id: string | null;
  bank_account: string | null;
  old_student_kiosk_enabled: boolean;
}

export async function listBranches(): Promise<BranchRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id, code, name, address, tax_id, legal_name, tax_branch_code, branch_settings(vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account, old_student_kiosk_enabled)")
    .order("code");
  if (error) console.error("[listBranches]", error);
  return (data ?? []).map((b) => {
    const s = Array.isArray(b.branch_settings) ? b.branch_settings[0] : b.branch_settings;
    return {
      id: b.id,
      code: b.code,
      name: b.name,
      address: b.address,
      tax_id: b.tax_id,
      legal_name: b.legal_name,
      tax_branch_code: b.tax_branch_code,
      vat_enabled: s?.vat_enabled ?? false,
      vat_inclusive: s?.vat_inclusive ?? true,
      vat_rate: Number(s?.vat_rate ?? 7),
      promptpay_id: s?.promptpay_id ?? null,
      bank_account: s?.bank_account ?? null,
      old_student_kiosk_enabled: s?.old_student_kiosk_enabled ?? false,
    };
  });
}

/** One branch with its receipt / VAT / payment settings and when the settings were last saved (D7). */
export async function getBranch(id: string): Promise<(BranchRow & { updated_at: string | null }) | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("id, code, name, address, tax_id, legal_name, tax_branch_code, branch_settings(vat_enabled, vat_inclusive, vat_rate, promptpay_id, bank_account, old_student_kiosk_enabled, updated_at)")
    .eq("id", id)
    .maybeSingle();
  if (error) console.error("[getBranch]", error);
  if (!data) return null;
  const s = Array.isArray(data.branch_settings) ? data.branch_settings[0] : data.branch_settings;
  return {
    id: data.id,
    code: data.code,
    name: data.name,
    address: data.address,
    tax_id: data.tax_id,
    legal_name: data.legal_name,
    tax_branch_code: data.tax_branch_code,
    vat_enabled: s?.vat_enabled ?? false,
    vat_inclusive: s?.vat_inclusive ?? true,
    vat_rate: Number(s?.vat_rate ?? 7),
    promptpay_id: s?.promptpay_id ?? null,
    bank_account: s?.bank_account ?? null,
    old_student_kiosk_enabled: s?.old_student_kiosk_enabled ?? false,
    updated_at: s?.updated_at ?? null,
  };
}

/** Who last changed a branch or its settings (D7); null when nothing was changed since the history began (MVP2.2). */
export async function getBranchLastEdit(id: string): Promise<{ by: string | null; at: string } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("created_at, actor_id")
    .eq("branch_id", id)
    .in("entity", ["branches", "branch_settings"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.error("[getBranchLastEdit]", error);
  if (!data) return null;
  const { data: actor } = data.actor_id
    ? await supabase.from("profiles").select("full_name").eq("id", data.actor_id).maybeSingle()
    : { data: null };
  return { by: actor?.full_name ?? null, at: data.created_at };
}

export async function listBranchOptions(): Promise<{ id: string; code: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").select("id, code, name").order("code");
  if (error) console.error("[listBranchOptions]", error);
  return data ?? [];
}

export interface ScheduleRow extends ClassKind {
  id: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  is_active: boolean;
}

export async function listSchedules(branchId: string): Promise<ScheduleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("class_schedules")
    .select("id, weekday, starts_at, ends_at, capacity, is_active, class_type, age_min, age_max")
    .eq("branch_id", branchId)
    .order("weekday")
    .order("starts_at");
  if (error) console.error("[listSchedules]", error);
  return data ?? [];
}

/** One class of one day on the schedule calendar. */
export interface DaySession extends ClassKind {
  id: string;
  schedule_id: string | null;
  class_date: string;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  is_override: boolean;
  /** Children booked or already checked in. */
  booked: number;
  trials: number;
}

/** Open classes of a branch between two dates, with how many children and trial visits each holds. */
export async function listWeekSessions(branchId: string, from: string, to: string): Promise<DaySession[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("class_sessions")
    .select("id, schedule_id, class_date, starts_at, ends_at, capacity, is_override, class_type, age_min, age_max")
    .eq("branch_id", branchId)
    .eq("cancelled", false)
    .gte("class_date", from)
    .lte("class_date", to)
    .order("class_date")
    .order("starts_at");
  if (error) console.error("[listWeekSessions]", error);
  const sessions = data ?? [];
  const ids = sessions.map((s) => s.id);
  if (ids.length === 0) return [];

  const [bookings, trials] = await Promise.all([
    supabase.from("bookings").select("class_session_id").in("class_session_id", ids).in("status", ["booked", "attended"]),
    supabase.from("registrations").select("trial_session_id").in("trial_session_id", ids).eq("status", "trial_booked"),
  ]);
  if (bookings.error) console.error("[listWeekSessions] bookings", bookings.error);
  if (trials.error) console.error("[listWeekSessions] trials", trials.error);
  const count = (list: (string | null)[], id: string) => list.filter((x) => x === id).length;
  const booked = (bookings.data ?? []).map((b) => b.class_session_id);
  const visiting = (trials.data ?? []).map((t) => t.trial_session_id);
  return sessions.map((s) => ({ ...s, booked: count(booked, s.id), trials: count(visiting, s.id) }));
}

export interface TemplateRow {
  id: string;
  branch_id: string | null;
  name: string;
  class_types: ClassType[];
  price: number;
  /** Regular price shown crossed out above a reduced one. */
  list_price: number | null;
  sessions: number | null;
  /** Bookings per week (Monday to Sunday); null = no limit */
  weekly_limit: number | null;
  duration_days: number;
  makeup_allowed: number;
  sort_order: number;
  is_active: boolean;
}

export async function listTemplates(): Promise<TemplateRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("package_templates")
    .select("id, branch_id, name, class_types, price, list_price, sessions, weekly_limit, duration_days, makeup_allowed, sort_order, is_active")
    .order("sort_order")
    .order("price");
  if (error) console.error("[listTemplates]", error);
  return (data ?? []).map((t) => ({ ...t, price: Number(t.price), list_price: t.list_price === null ? null : Number(t.list_price) }));
}

/** Class types in each branch's active weekly timetable: a branch sells a package only if it has every type in it. */
export async function classTypesByBranch(): Promise<Map<string, Set<ClassType>>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("class_schedules").select("branch_id, class_type").eq("is_active", true);
  if (error) console.error("[classTypesByBranch]", error);
  const map = new Map<string, Set<ClassType>>();
  for (const r of data ?? []) map.set(r.branch_id, (map.get(r.branch_id) ?? new Set<ClassType>()).add(r.class_type));
  return map;
}

/** School-wide membership prices (price_settings with branch_id null). */
export async function getMembershipPrices(): Promise<{ membership_new: number; membership_renewal: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("price_settings")
    .select("key, amount")
    .is("branch_id", null)
    .in("key", ["membership_new", "membership_renewal"]);
  if (error) console.error("[getMembershipPrices]", error);
  const get = (k: string) => Number(data?.find((r) => r.key === k)?.amount ?? 0);
  return { membership_new: get("membership_new"), membership_renewal: get("membership_renewal") };
}

export interface UserRow {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  branch_ids: string[];
}

export async function listUsers(): Promise<UserRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, profile_branches(branch_id)")
    .order("role")
    .order("full_name");
  if (error) console.error("[listUsers]", error);
  return (data ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    role: p.role,
    branch_ids: (p.profile_branches ?? []).map((b) => b.branch_id),
  }));
}

export interface HolidayRow {
  id: string;
  /** null = every branch. */
  branch_id: string | null;
  holiday_date: string;
  name: string | null;
}

export async function listHolidays(from: string, to?: string): Promise<HolidayRow[]> {
  const supabase = await createClient();
  let query = supabase.from("holidays").select("id, branch_id, holiday_date, name").gte("holiday_date", from);
  if (to) query = query.lte("holiday_date", to);
  const { data, error } = await query.order("holiday_date");
  if (error) console.error("[listHolidays]", error);
  return data ?? [];
}
