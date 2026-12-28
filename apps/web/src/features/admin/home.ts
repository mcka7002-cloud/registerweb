/** Applications still waiting for a next step; the review list also returns the recently closed ones. */
export function openRegistrations<T extends { status: string }>(rows: T[]): T[] {
  return rows.filter((r) => r.status === "pending" || r.status === "trial_booked");
}
