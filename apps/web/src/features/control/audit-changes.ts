export type AuditChange = { field: string; from: unknown; to: unknown; hidden: boolean };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Columns in an `audit_logs.data` value: `{changes: {col: [old, new]}}` of an update (`true` instead of the pair = changed,
 * value not stored), `{new: {…}}` of an added row or `{old: {…}}` of a deleted one. Empty for rows written before MVP2.2.
 */
export function auditChanges(data: Record<string, unknown> | null): AuditChange[] {
  if (isRecord(data?.changes)) {
    return Object.entries(data.changes).map(([field, v]) =>
      Array.isArray(v)
        ? { field, from: v[0] ?? null, to: v[1] ?? null, hidden: false }
        : { field, from: null, to: null, hidden: true },
    );
  }
  if (isRecord(data?.new)) return Object.entries(data.new).map(([field, to]) => ({ field, from: null, to, hidden: false }));
  if (isRecord(data?.old)) return Object.entries(data.old).map(([field, from]) => ({ field, from, to: null, hidden: false }));
  return [];
}
