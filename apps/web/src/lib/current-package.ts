/** The part of an active package that decides which one a student is using now. */
export interface UsablePackage {
  /** null = unlimited */
  remaining: number | null;
  starts_on: string | null;
  created_at: string;
}

/**
 * The package to show as "the" package: one with sessions left before an empty one, one that has started before one that
 * has not, and the older before the newer, because a renewal waits for the old package (`package_blocked_by`).
 */
export function currentPackage<P extends UsablePackage>(active: readonly P[]): P | null {
  const rank = (p: P) => (p.remaining === 0 ? 2 : 0) + (p.starts_on === null ? 1 : 0);
  return [...active].sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at))[0] ?? null;
}
