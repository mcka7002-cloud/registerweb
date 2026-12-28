import type { Role } from "@/lib/auth";

/** The retired role stays in the database enum but nobody may have it (check `profiles_role_no_manager`). */
export type Assignable = Exclude<Role, "branch_manager">;
export const assignable = (r: Role): Assignable => (r === "branch_manager" ? "teacher" : r);
export const ASSIGNABLE_ROLES: Assignable[] = ["admin", "teacher", "customer", "kiosk"];

/** `?role=` of /admin/users; anything else is every role (null). */
export function roleFilter(raw: string | undefined): Assignable | null {
  return ASSIGNABLE_ROLES.find((r) => r === raw) ?? null;
}

/** The rows to show, and the chip counts over what the search found. */
export function filterUsers<T extends { role: Role; full_name: string; email: string }>(users: T[], q: string, role: Assignable | null) {
  const needle = q.trim().toLowerCase();
  const found = needle
    ? users.filter((u) => u.full_name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle))
    : users;
  const counts = { all: found.length, admin: 0, teacher: 0, customer: 0, kiosk: 0 };
  for (const u of found) counts[assignable(u.role)] += 1;
  return { shown: role ? found.filter((u) => assignable(u.role) === role) : found, counts };
}

export function usersHref(q: string, role: Assignable | null): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  const query = params.toString();
  return query ? `/admin/users?${query}` : "/admin/users";
}
