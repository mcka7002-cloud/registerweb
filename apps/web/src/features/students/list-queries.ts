import { daysBetween } from "@registerweb/domain";
import { createClient } from "@/lib/supabase/server";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Package state shown in the D2 status pill (display only; the database still decides what can be booked). */
export type PackageState = "active" | "soon" | "expired" | "none";

/** "ใกล้หมด": this many sessions left or fewer, or this many days to expiry or fewer. */
export const SOON_SESSIONS = 2;
export const SOON_DAYS = 7;

export interface StudentListItem {
  id: string;
  code: string;
  name: string;
  nickname: string | null;
  status: "active" | "inactive";
  beltRankId: number;
  belt: string | null;
  membershipExpiresOn: string | null;
  /** the active package (latest paid), else the latest expired one */
  pkg: { sessions: number | null; days: number; remaining: number | null; expiresOn: string | null } | null;
  pkgState: PackageState;
}

type PackageEmbed = {
  status: "active" | "expired" | "void";
  sessions_total: number | null;
  sessions_used: number;
  bonus_sessions: number;
  duration_days: number;
  expires_on: string | null;
  paid_on: string;
};

function stateOf(p: StudentListItem["pkg"], active: boolean, today: string): PackageState {
  if (!p) return "none";
  if (!active) return "expired";
  if ((p.remaining != null && p.remaining <= 0) || (p.expiresOn != null && p.expiresOn < today)) return "expired";
  if ((p.remaining != null && p.remaining <= SOON_SESSIONS) || (p.expiresOn != null && daysBetween(today, p.expiresOn) <= SOON_DAYS)) {
    return "soon";
  }
  return "active";
}

/**
 * Students of my branches (RLS) matching the search, with their current package, for the D2 table, filter chips
 * and paging. Search: Thai/English name, nickname or code.
 */
export async function listStudentsWithPackages(q: string, today: string): Promise<StudentListItem[]> {
  const supabase = await createClient();
  let query = supabase
    .from("students")
    .select(
      "id, code, first_name, last_name, nickname, status, membership_expires_on, belt_rank_id, belt_ranks(name_th), student_packages(status, sessions_total, sessions_used, bonus_sessions, duration_days, expires_on, paid_on)",
    )
    .is("anonymized_at", null)
    .order("code")
    .limit(2000);
  // PostgREST `or` uses commas/parentheses as syntax; strip them from the user's text.
  const term = q.replace(/[,()*%\\]/g, " ").trim();
  if (term) {
    const like = `%${term}%`;
    query = query.or(
      ["code", "first_name", "last_name", "nickname", "first_name_en", "last_name_en"].map((c) => `${c}.ilike.${like}`).join(","),
    );
  }
  const { data, error } = await query;
  if (error) console.error("[listStudentsWithPackages]", error);

  return (data ?? []).map((s) => {
    const pkgs = ((s.student_packages ?? []) as PackageEmbed[])
      .filter((p) => p.status !== "void")
      .sort((a, b) => b.paid_on.localeCompare(a.paid_on));
    const activePkg = pkgs.find((p) => p.status === "active");
    const chosen = activePkg ?? pkgs[0] ?? null;
    const pkg = chosen
      ? {
          sessions: chosen.sessions_total,
          days: chosen.duration_days,
          remaining: chosen.sessions_total == null ? null : chosen.sessions_total + chosen.bonus_sessions - chosen.sessions_used,
          expiresOn: chosen.expires_on,
        }
      : null;
    return {
      id: s.id,
      code: s.code,
      name: `${s.first_name} ${s.last_name}`,
      nickname: s.nickname,
      status: s.status,
      beltRankId: s.belt_rank_id,
      belt: one(s.belt_ranks)?.name_th ?? null,
      membershipExpiresOn: s.membership_expires_on,
      pkg,
      pkgState: stateOf(pkg, activePkg != null, today),
    };
  });
}
