/**
 * Seed users of the local database (packages/db/supabase/seed.sql). Each one opens on its own address,
 * `<key>.localhost`: browsers keep cookies per host, so every role stays signed in side by side.
 * `guest` is nobody: the step is done signed out.
 */
export const DEV_USERS = [
  { key: "admin", email: "admin@demo.test" },
  { key: "admin2", email: "admin2@demo.test" },
  { key: "manager", email: "manager@demo.test" },
  { key: "teacher", email: "teacher@demo.test" },
  { key: "teacher2", email: "teacher2@demo.test" },
  { key: "parent", email: "parent@demo.test" },
  { key: "newparent", email: "newparent@demo.test" },
  { key: "kiosk", email: "kiosk@demo.test" },
  { key: "guest", email: null },
] as const;

export type DevUserKey = (typeof DEV_USERS)[number]["key"];

/** The signed-in users of the "เปิดเป็น" row. */
export const SIGNED_IN_USERS: DevUserKey[] = DEV_USERS.filter((u) => u.email !== null).map((u) => u.key);

/** `teacher` → `http://teacher.localhost:3000/dev/open?as=teacher&…`: signs that address in, then opens the page. */
export function openHref(user: DevUserKey, port: string, target: { step?: string; page?: string; student?: string } = {}): string {
  const query = new URLSearchParams({ as: user, ...target });
  return `http://${user}.localhost${port ? `:${port}` : ""}/dev/open?${query}`;
}

/** One browser tab per role: a second click reuses the tab instead of opening another. */
export const tabName = (user: DevUserKey) => `registerweb-${user}`;
