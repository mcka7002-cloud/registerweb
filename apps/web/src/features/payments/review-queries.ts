import type { ClassType } from "@registerweb/domain";
import { fileUrl } from "@/lib/files/access";
import { createClient } from "@/lib/supabase/server";
import { todayInBangkok } from "@/lib/utils";
import type { PaymentMethod } from "./queries";
import { sumBaht } from "./takings";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** One line of a slip order, with what the package label needs (sessions / days) when it is a package. */
export interface ReviewQueueItem {
  description: string;
  amount: number;
  itemType: string;
  sessions: number | null;
  days: number | null;
  classTypes: ClassType[];
  isPackage: boolean;
}

/** A slip waiting for review, shaped for the D1 queue and detail panes. */
export interface ReviewQueueOrder {
  id: string;
  total: number;
  /** order.subtotal (before VAT) and order.vat_amount, as the database computed them */
  net: number;
  vat: number;
  /** branch VAT rate in percent, for the "VAT 7%" line (display only) */
  vatRate: number;
  method: PaymentMethod | null;
  created_at: string;
  /** Day the parent says the money was sent (YYYY-MM-DD); null on orders from before MVP2.2. */
  transferredOn: string | null;
  parent: string | null;
  branch: string | null;
  slipUrl: string | null;
  student: { name: string; nickname: string | null; code: string; membershipExpiresOn: string | null } | null;
  items: ReviewQueueItem[];
}

type StudentEmbed = {
  code: string;
  first_name: string;
  last_name: string;
  nickname: string | null;
  membership_expires_on: string | null;
};
type TemplateEmbed = { sessions: number | null; duration_days: number; class_types: ClassType[] };
type ItemEmbed = {
  description: string;
  amount: number;
  item_type: string;
  package_templates: TemplateEmbed | TemplateEmbed[] | null;
  students: StudentEmbed | StudentEmbed[] | null;
};

/**
 * Slips waiting for review in the caller's branches (RLS scopes), oldest first ("เรียงจากส่งก่อน"),
 * with signed slip URLs, the VAT split and the student's membership date.
 */
export async function listReviewQueue(): Promise<ReviewQueueOrder[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, total, subtotal, vat_amount, pay_method, created_at, transferred_on, slip_path, branch_id, account:profiles!orders_account_id_fkey(full_name), branches(name), order_items(description, amount, item_type, package_templates(sessions, duration_days, class_types), students(code, first_name, last_name, nickname, membership_expires_on))",
    )
    .eq("status", "pending_review")
    .order("created_at", { ascending: true });
  if (error) console.error("[listReviewQueue]", error);
  const rows = data ?? [];
  if (rows.length === 0) return [];

  const branchIds = [...new Set(rows.map((o) => o.branch_id))];
  const { data: settings, error: settingsError } = await supabase
    .from("branch_settings")
    .select("branch_id, vat_enabled, vat_rate")
    .in("branch_id", branchIds);
  if (settingsError) console.error("[listReviewQueue] settings", settingsError);
  const rateOf = (branchId: string) => {
    const s = (settings ?? []).find((x) => x.branch_id === branchId);
    return s?.vat_enabled ? Number(s.vat_rate) : 0;
  };

  return rows.map((o) => {
    const items = (o.order_items ?? []) as ItemEmbed[];
    const firstStudent = items.map((i) => one(i.students)).find((s) => s != null) ?? null;
    return {
      id: o.id,
      total: Number(o.total),
      net: Number(o.subtotal),
      vat: Number(o.vat_amount),
      vatRate: rateOf(o.branch_id),
      method: o.pay_method,
      created_at: o.created_at,
      transferredOn: o.transferred_on,
      parent: one(o.account)?.full_name ?? null,
      branch: one(o.branches)?.name ?? null,
      slipUrl: o.slip_path ? fileUrl("slips", o.slip_path) : null,
      student: firstStudent
        ? {
            name: `${firstStudent.first_name} ${firstStudent.last_name}`,
            nickname: firstStudent.nickname,
            code: firstStudent.code,
            membershipExpiresOn: firstStudent.membership_expires_on,
          }
        : null,
      items: items.map((i) => {
        const tpl = one(i.package_templates);
        return {
          description: i.description,
          amount: Number(i.amount),
          itemType: i.item_type,
          sessions: tpl?.sessions ?? null,
          days: tpl?.duration_days ?? null,
          classTypes: tpl?.class_types ?? [],
          isPackage: i.item_type === "package" && tpl != null,
        };
      }),
    };
  });
}

export interface ReviewedToday {
  /** Approved slips whose receipt still stands; `approvedTotal` is their sum. */
  approved: number;
  approvedTotal: number;
  /** Approved today, receipt cancelled since: in neither of the two numbers above (B-118). */
  cancelled: number;
  rejected: number;
}

/** Slip orders reviewed since midnight Bangkok time in the caller's branches: "ตรวจแล้ววันนี้" and the D1d summary. */
export async function getReviewedToday(): Promise<ReviewedToday> {
  const supabase = await createClient();
  const since = `${todayInBangkok()}T00:00:00+07:00`;
  const { data, error } = await supabase
    .from("orders")
    .select("status, total, documents(status)")
    .in("status", ["approved", "rejected"])
    .not("slip_path", "is", null)
    .gte("reviewed_at", since);
  if (error) console.error("[getReviewedToday]", error);
  const rows = data ?? [];
  const approved = rows.filter((r) => r.status === "approved");
  const standing = approved.filter((r) => one(r.documents)?.status !== "void");
  return {
    approved: standing.length,
    approvedTotal: sumBaht(standing.map((r) => Number(r.total))),
    cancelled: approved.length - standing.length,
    rejected: rows.length - approved.length,
  };
}
