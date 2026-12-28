import type { ClassType } from "@registerweb/domain";
import { bookingMode, type BookingMode } from "@/features/booking/regular";
import { isAdult } from "@/features/register/age";
import { currentPackage } from "@/lib/current-package";
import { createClient } from "@/lib/supabase/server";
import { todayInBangkok } from "@/lib/utils";
import { waitingPackageIds } from "@/lib/waiting-packages";

export interface PortalPackage {
  id: string;
  name: string;
  /** null = unlimited */
  sessionsLeft: number | null;
  /** sessions bought plus bonus sessions; null = unlimited */
  sessionsTotal: number | null;
  /** Classes from today on that are booked with this package (they take a session when attended). */
  booked: number;
  durationDays: number;
  classTypes: ClassType[];
  startsOn: string | null;
  expiresOn: string | null;
  /** Bought early: an older package of the same class type must be used up first. */
  waiting: boolean;
  /** Classes a week (null = no limit). */
  weeklyLimit: number | null;
  mustStartBy: string;
  /** The weekly classes picked once (M9) or set by a teacher (D3f); null = not chosen. */
  regularSchedules: string[] | null;
  /** How the package is booked, as SQL `_package_mode`. */
  mode: BookingMode;
}

export interface PortalSession {
  id: string;
  classDate: string;
  startsAt: string;
  endsAt: string;
  classType: ClassType;
  ageMin: number | null;
  ageMax: number | null;
}

export interface PortalAttendance {
  id: string;
  scannedAt: string;
  classDate: string | null;
  startsAt: string | null;
  isTrial: boolean;
  manual: boolean;
}

export interface PortalStudent {
  id: string;
  code: string;
  fullName: string;
  nickname: string | null;
  /** 20 or older: gives consent in the first person. */
  adult: boolean;
  beltName: string | null;
  beltRankId: number;
  /** classes attended since the last belt exam, and how many the current rank needs */
  examCounter: number;
  classesRequired: number | null;
  branchName: string | null;
  membershipExpiresOn: string | null;
  photoPath: string | null;
  /** Active packages, the one in use first. */
  packages: PortalPackage[];
  bookings: PortalSession[];
  attendances: PortalAttendance[];
  /** Slip purchase waiting for a teacher, or the latest one rejected in the last 7 days. */
  order: PortalOrder | null;
}

export interface PortalOrder {
  status: "pending_review" | "rejected";
  total: number;
  createdAt: string;
  rejectReason: string | null;
}

/** Students linked to this account (student_accounts, RLS-scoped) with packages, upcoming bookings and recent attendance. */
export async function loadPortal(accountId: string): Promise<PortalStudent[]> {
  const supabase = await createClient();

  const { data: links, error: linksError } = await supabase
    .from("student_accounts")
    .select("student_id")
    .eq("account_id", accountId);
  if (linksError) console.error("[loadPortal] student_accounts", linksError);
  const ids = (links ?? []).map((l) => l.student_id);
  if (ids.length === 0) return [];

  const today = todayInBangkok();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [studentsRes, packagesRes, bookingsRes, attendanceLists, ordersRes] = await Promise.all([
    supabase
      .from("students")
      .select("id, code, first_name, last_name, nickname, birth_date, membership_expires_on, photo_path, belt_rank_id, exam_counter, belt_ranks(name_th, classes_required), branches(name)")
      .in("id", ids)
      .order("code"),
    supabase
      .from("student_packages")
      .select("id, student_id, name, sessions_total, sessions_used, sessions_lost, bonus_sessions, duration_days, class_types, starts_on, expires_on, must_start_by, weekly_limit, regular_schedules, created_at")
      .in("student_id", ids)
      .eq("status", "active")
      .order("created_at"),
    supabase
      .from("bookings")
      .select("id, student_id, student_package_id, class_sessions!inner(id, class_date, starts_at, ends_at, class_type, age_min, age_max)")
      .in("student_id", ids)
      .eq("status", "booked")
      .gte("class_sessions.class_date", today),
    Promise.all(
      ids.map((id) =>
        supabase
          .from("attendances")
          .select("id, student_id, scanned_at, is_trial, method, class_sessions(class_date, starts_at)")
          .eq("student_id", id)
          .is("voided_at", null)
          .order("scanned_at", { ascending: false })
          .limit(10),
      ),
    ),
    supabase
      .from("orders")
      .select("id, status, total, created_at, reject_reason, order_items!inner(student_id)")
      .eq("account_id", accountId)
      .in("order_items.student_id", ids)
      .or(`status.eq.pending_review,and(status.eq.rejected,created_at.gte.${weekAgo})`)
      .order("created_at", { ascending: false }),
  ]);
  if (ordersRes.error) console.error("[loadPortal] orders", ordersRes.error);
  if (studentsRes.error) console.error("[loadPortal] students", studentsRes.error);
  if (packagesRes.error) console.error("[loadPortal] student_packages", packagesRes.error);
  if (bookingsRes.error) console.error("[loadPortal] bookings", bookingsRes.error);
  attendanceLists.forEach((r) => r.error && console.error("[loadPortal] attendances", r.error));

  // A package can only wait when the student has another one; most students have one, so this usually asks nothing.
  const packageRows = (packagesRes.data ?? []).map((p) => ({
    ...p,
    remaining: p.sessions_total === null ? null : p.sessions_total + p.bonus_sessions - p.sessions_used - p.sessions_lost,
  }));
  const waiting = await waitingPackageIds(
    packageRows.filter((p) => p.starts_on === null && packageRows.some((q) => q.id !== p.id && q.student_id === p.student_id)).map((p) => p.id),
    today,
  );
  const packagesOf = (studentId: string): PortalPackage[] => {
    const mine = packageRows.filter((p) => p.student_id === studentId);
    const inUse = currentPackage(mine);
    return (inUse ? [inUse, ...mine.filter((p) => p.id !== inUse.id)] : mine).map((p) => ({
      id: p.id,
      name: p.name,
      sessionsLeft: p.remaining,
      sessionsTotal: p.sessions_total === null ? null : p.sessions_total + p.bonus_sessions,
      booked: (bookingsRes.data ?? []).filter((b) => b.student_package_id === p.id).length,
      durationDays: p.duration_days,
      classTypes: p.class_types,
      startsOn: p.starts_on,
      expiresOn: p.expires_on,
      waiting: waiting.has(p.id),
      weeklyLimit: p.weekly_limit,
      mustStartBy: p.must_start_by,
      regularSchedules: p.regular_schedules,
      mode: bookingMode(p),
    }));
  };

  return (studentsRes.data ?? []).map((s) => ({
    id: s.id,
    code: s.code,
    fullName: `${s.first_name} ${s.last_name}`,
    nickname: s.nickname,
    adult: isAdult(s.birth_date),
    beltName: s.belt_ranks?.name_th ?? null,
    beltRankId: s.belt_rank_id,
    examCounter: s.exam_counter,
    classesRequired: s.belt_ranks?.classes_required ?? null,
    branchName: s.branches?.name ?? null,
    membershipExpiresOn: s.membership_expires_on,
    photoPath: s.photo_path,
    packages: packagesOf(s.id),
    bookings: (bookingsRes.data ?? [])
      .filter((b) => b.student_id === s.id)
      .map((b) => ({
        id: b.id,
        classDate: b.class_sessions.class_date,
        startsAt: b.class_sessions.starts_at,
        endsAt: b.class_sessions.ends_at,
        classType: b.class_sessions.class_type,
        ageMin: b.class_sessions.age_min,
        ageMax: b.class_sessions.age_max,
      }))
      .sort((a, b) => (a.classDate + a.startsAt).localeCompare(b.classDate + b.startsAt)),
    attendances: attendanceLists
      .flatMap((r) => r.data ?? [])
      .filter((a) => a.student_id === s.id)
      .map((a) => ({
        id: a.id,
        scannedAt: a.scanned_at,
        classDate: a.class_sessions?.class_date ?? null,
        startsAt: a.class_sessions?.starts_at ?? null,
        isTrial: a.is_trial,
        manual: a.method === "manual",
      })),
    order: pickOrder(ordersRes.data ?? [], s.id),
  }));
}

type OrderRow = {
  status: string;
  total: number;
  created_at: string;
  reject_reason: string | null;
  order_items: { student_id: string | null }[];
};

/** A pending order wins over a rejected one; rows arrive newest first. */
function pickOrder(rows: OrderRow[], studentId: string): PortalOrder | null {
  const mine = rows.filter((o) => o.order_items.some((i) => i.student_id === studentId));
  const o = mine.find((r) => r.status === "pending_review") ?? mine.find((r) => r.status === "rejected");
  if (!o) return null;
  return {
    status: o.status as PortalOrder["status"],
    total: Number(o.total),
    createdAt: o.created_at,
    rejectReason: o.reject_reason,
  };
}

export interface PortalReceipt {
  id: string;
  docNo: string;
  /** Day the school received the money (YYYY-MM-DD). */
  paidOn: string;
  total: number;
  voided: boolean;
}

/**
 * Receipts for one student's orders that this account placed (RLS `order_items_read` + `documents_own`), newest
 * first. Counter sales recorded without this account are not visible to the parent.
 */
export async function listStudentReceipts(studentId: string): Promise<PortalReceipt[]> {
  const supabase = await createClient();
  const { data: items, error: itemsError } = await supabase.from("order_items").select("order_id").eq("student_id", studentId);
  if (itemsError) console.error("[listStudentReceipts] order_items", itemsError);
  const orderIds = [...new Set((items ?? []).map((i) => i.order_id))];
  if (orderIds.length === 0) return [];

  const { data, error } = await supabase
    .from("documents")
    .select("id, doc_no, paid_on, total, status")
    .in("order_id", orderIds)
    .order("issued_at", { ascending: false })
    .limit(20);
  if (error) console.error("[listStudentReceipts] documents", error);
  return (data ?? []).map((d) => ({
    id: d.id,
    docNo: d.doc_no,
    paidOn: d.paid_on,
    total: Number(d.total),
    voided: d.status === "void",
  }));
}
