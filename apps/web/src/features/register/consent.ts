/**
 * Version of the consent texts on screen: `pdpaTitle`/`pdpa`, `healthTitle`/`health` and `publishTitle`/`publish` in
 * messages/th/register.json, and the same six under `adult` (the first person, for students of 20 or older, with the
 * same meaning). Every consent is stored with it. The full text of each version is kept in
 * docs/privacy/consent-<version>-th.md: changing one of those texts needs a new version and a new file.
 */
export const CONSENT_VERSION = "2026-12";

export const CONSENT_KINDS = ["pdpa", "health", "publish"] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

/** Columns of `consent_log` that `consentStates` needs. */
export const CONSENT_LOG_COLS = "id, kind, granted, version, note, registration_id, created_at";
export interface ConsentLogRow {
  id: number;
  kind: string;
  granted: boolean;
  version: string | null;
  note: string | null;
  registration_id: string | null;
  created_at: string;
}

export interface ConsentState {
  kind: ConsentKind;
  granted: boolean;
  /** When it was given, refused or withdrawn; null when nobody knows. */
  at: string | null;
  /** Version of the text that was accepted; null = from before versions were stored. */
  version: string | null;
  /** Where staff took it from (a paper form); null when the parent answered in the app. */
  note: string | null;
  /** Turned off after the application, not just left unticked on it. */
  withdrawn: boolean;
}

/**
 * Where each consent stands: the latest `consent_log` row of its kind. Without a row (students and applications from
 * before this log, and imported students) `stored` is what the student or the application itself holds.
 */
export function consentStates(
  rows: readonly ConsentLogRow[],
  stored: Record<ConsentKind, { granted: boolean; at: string | null }>,
): ConsentState[] {
  return CONSENT_KINDS.map((kind) => {
    const last = rows.filter((r) => r.kind === kind).reduce<ConsentLogRow | null>((a, b) => (a && a.id > b.id ? a : b), null);
    if (!last) return { kind, ...stored[kind], version: null, note: null, withdrawn: false };
    return {
      kind,
      granted: last.granted,
      at: last.created_at,
      version: last.version,
      note: last.note,
      withdrawn: !last.granted && last.registration_id === null,
    };
  });
}

/** What to write on the pill. "unknown" = nothing was ever recorded (imported students), which is not a refusal. */
export function consentAnswer(c: ConsentState): "yes" | "no" | "unknown" {
  if (c.granted) return "yes";
  return c.at === null ? "unknown" : "no";
}
