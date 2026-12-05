import type { DevUserKey } from "./roles";

/**
 * Test data the panel can create: the names `public.dev_setup` takes (packages/db/supabase/dev/test_panel.sql) and
 * where to look at the result. `student` opens the parent's page of the new student.
 */
export const SETUPS = [
  { name: "class_now", opens: { user: "kiosk", page: "kiosk" } },
  { name: "ready", opens: { user: "kiosk", page: "kiosk" } },
  { name: "no_sessions", opens: { user: "kiosk", page: "kiosk" } },
  { name: "expired", opens: { user: "kiosk", page: "kiosk" } },
  { name: "other_branch", opens: { user: "kiosk", page: "kiosk" } },
  { name: "membership_expired", opens: { user: "parent", page: "student" } },
  { name: "slip_waiting", opens: { user: "teacher", page: "payments" } },
  { name: "exam_ready", opens: { user: "parent", page: "student" } },
  { name: "pick_days", opens: { user: "parent", page: "student" } },
] as const satisfies readonly { name: string; opens: { user: DevUserKey; page: string } }[];

export type SetupName = (typeof SETUPS)[number]["name"];
export const SETUP_NAMES = SETUPS.map((s) => s.name) as [SetupName, ...SetupName[]];

/** What `dev_setup` returns; `class_now` makes no student. */
export interface SetupResult {
  code?: string;
  student_id?: string;
  nickname?: string;
  class_time?: string;
}

/** Rows `dev_nightly` changed. */
export interface NightlyResult {
  absent: number;
  expired: number;
  inactive: number;
}
