import type { Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AUDIT_PAGE_SIZE, bangkokRange, type AuditFilters } from "./audit";
import { auditChanges } from "./audit-changes";
import type { AuditNames } from "./audit-text";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

async function profileNames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (unique.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, full_name").in("id", unique);
  if (error) console.error("[profileNames]", error);
  return new Map((data ?? []).map((p) => [p.id, p.full_name]));
}

async function branchNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("branches").select("id, name").in("id", unique);
  if (error) console.error("[branchNames]", error);
  return new Map((data ?? []).map((b) => [b.id, b.name]));
}

/** Columns that say which row was changed: the history of an update holds only the row's id and the changed columns. */
const SUBJECT_COLUMNS: Record<string, string> = {
  profiles: "full_name",
  package_templates: "name",
  price_settings: "key",
  class_schedules: "weekday, starts_at",
  students: "first_name, last_name",
};

/** Actions on a student without "changes": the history still has to say which student. */
const NAMED_ACTIONS = new Set(["set_consent", "move_student", "add_old_student", "open_claim", "claim_student", "unlink_parent"]);

type SubjectRow = { action: string; entity: string; entity_id: string | null; data: Record<string, unknown> | null };
const hasSubject = (r: SubjectRow): r is SubjectRow & { entity_id: string } =>
  r.entity_id !== null && r.entity in SUBJECT_COLUMNS && (NAMED_ACTIONS.has(r.action) || (!!r.data && "changes" in r.data));

async function listSubjects(rows: SubjectRow[]): Promise<Map<string, Record<string, unknown>>> {
  const wanted = rows.filter(hasSubject);
  const supabase = await createClient();
  const found = await Promise.all(
    [...new Set(wanted.map((r) => r.entity))].map(async (table) => {
      const ids = [...new Set(wanted.filter((r) => r.entity === table).map((r) => r.entity_id))];
      const { data, error } = await supabase
        .from(table as "profiles")
        .select(`id, ${SUBJECT_COLUMNS[table]}`)
        .in("id", ids);
      if (error) console.error("[listSubjects]", table, error);
      return (data ?? []) as unknown as ({ id: string } & Record<string, unknown>)[];
    }),
  );
  return new Map(found.flat().map(({ id, ...columns }) => [id, columns]));
}

export interface AuditRow {
  id: number;
  created_at: string;
  branch: string | null;
  actor: string | null; // full name; null = unknown / system
  actor_id: string | null;
  action: string;
  entity: string;
  data: Record<string, unknown> | null;
  /** Columns naming the changed row (whose role, which package) as it is today; null when `data` says it already. */
  subject: Record<string, unknown> | null;
}

/**
 * One page of `audit_logs` (admin only through RLS), newest first; `hasNext` when another page exists. `names` holds the
 * names of the branches and people whose ids are inside `data`.
 */
export async function listAuditLogs(f: AuditFilters): Promise<{ rows: AuditRow[]; hasNext: boolean; names: AuditNames }> {
  const supabase = await createClient();
  const { gte, lt } = bangkokRange(f.from, f.to);
  const offset = (f.page - 1) * AUDIT_PAGE_SIZE;
  let q = supabase
    .from("audit_logs")
    .select("id, created_at, branch_id, actor_id, action, entity, entity_id, data, branches(name)")
    .gte("created_at", gte)
    .lt("created_at", lt)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + AUDIT_PAGE_SIZE); // one extra row tells whether a next page exists
  if (f.branch) q = q.eq("branch_id", f.branch);
  if (f.action) q = q.eq("action", f.action);
  const { data, error } = await q;
  if (error) console.error("[listAuditLogs]", error);
  const rows = data ?? [];
  const page = rows.slice(0, AUDIT_PAGE_SIZE).map((r) => ({
    ...r,
    data: r.data && typeof r.data === "object" && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : null,
  }));
  const idsIn = (field: string) =>
    page
      .flatMap((r) => auditChanges(r.data))
      .filter((c) => c.field === field)
      .flatMap((c) => [c.from, c.to])
      .filter((v): v is string => typeof v === "string");
  const [people, branches, subjects] = await Promise.all([
    profileNames([...page.map((r) => r.actor_id), ...idsIn("profile_id")]),
    branchNames([
      ...idsIn("branch_id"),
      ...page.flatMap((r) => [r.data?.from_branch, r.data?.to_branch]).filter((v): v is string => typeof v === "string"),
    ]),
    listSubjects(page),
  ]);
  return {
    hasNext: rows.length > AUDIT_PAGE_SIZE,
    names: new Map([...people, ...branches]),
    rows: page.map((r) => ({
      id: r.id,
      created_at: r.created_at,
      branch: one(r.branches)?.name ?? null,
      actor_id: r.actor_id,
      actor: r.actor_id ? (people.get(r.actor_id) ?? null) : null,
      action: r.action,
      entity: r.entity,
      data: r.data,
      subject: hasSubject(r) ? (subjects.get(r.entity_id) ?? null) : null,
    })),
  };
}

export interface VoidInfo {
  status: "issued" | "void";
  reason: string | null;
  requestedAt: string | null;
  requested_by_id: string | null;
  requestedBy: string | null;
  requestedByRole: Role | null;
  voidedAt: string | null;
  voidedBy: string | null;
}

/** Void request / void state of a document (null when RLS hides it). Names only resolve for staff. */
export async function getVoidInfo(documentId: string): Promise<VoidInfo | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("status, void_reason, void_requested_at, void_requested_by, voided_at, voided_by")
    .eq("id", documentId)
    .maybeSingle();
  if (error) console.error("[getVoidInfo]", error);
  if (!data) return null;
  const ids = [data.void_requested_by, data.voided_by].filter((x): x is string => !!x);
  const { data: people, error: peopleError } =
    ids.length > 0 ? await supabase.from("profiles").select("id, full_name, role").in("id", ids) : { data: [], error: null };
  if (peopleError) console.error("[getVoidInfo] profiles", peopleError);
  const person = (id: string | null) => (id ? ((people ?? []).find((p) => p.id === id) ?? null) : null);
  const requester = person(data.void_requested_by);
  return {
    status: data.status,
    reason: data.void_reason,
    requestedAt: data.void_requested_at,
    requested_by_id: data.void_requested_by,
    requestedBy: requester?.full_name ?? null,
    requestedByRole: requester?.role ?? null,
    voidedAt: data.voided_at,
    voidedBy: person(data.voided_by)?.full_name ?? null,
  };
}

export interface VoidRequestRow {
  id: string;
  doc_no: string;
  total: number;
  branch: string | null;
  customer_name: string;
  requested_by: string | null;
  requested_by_id: string | null;
  requested_at: string;
  reason: string | null;
}

/** Receipts waiting for the admin to approve or reject a void request, oldest first. */
export async function listVoidRequests(): Promise<VoidRequestRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, doc_no, total, customer_name, void_reason, void_requested_at, void_requested_by, branches(name)")
    .eq("status", "issued")
    .not("void_requested_at", "is", null)
    .order("void_requested_at", { ascending: true });
  if (error) console.error("[listVoidRequests]", error);
  const rows = data ?? [];
  const names = await profileNames(rows.map((r) => r.void_requested_by));
  return rows.map((r) => ({
    id: r.id,
    doc_no: r.doc_no,
    total: Number(r.total),
    branch: one(r.branches)?.name ?? null,
    customer_name: r.customer_name,
    requested_by: r.void_requested_by ? (names.get(r.void_requested_by) ?? null) : null,
    requested_by_id: r.void_requested_by,
    requested_at: r.void_requested_at as string,
    reason: r.void_reason,
  }));
}
