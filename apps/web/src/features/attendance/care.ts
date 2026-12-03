/** What `careFor` needs from a student. Select these columns for the staff roster only, never for a kiosk query. */
export interface CareSource {
  medical_notes: string | null;
  health_consent_at: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  guardians: { full_name: string; phones: string[]; sort_order: number }[];
}

export interface Care {
  note: string;
  contact: string | null;
  phone: string | null;
}

/**
 * What a teacher sees for a child with a health note and the parent's consent: the note and whom to call (the first
 * guardian, or the emergency contact for adults without one). Null = no mark on the class list.
 */
export function careFor(s: CareSource): Care | null {
  const note = s.medical_notes?.trim();
  if (!note || !s.health_consent_at) return null;
  const guardian = [...s.guardians].sort((a, b) => a.sort_order - b.sort_order)[0];
  return guardian
    ? { note, contact: guardian.full_name, phone: guardian.phones[0] ?? null }
    : { note, contact: s.emergency_name, phone: s.emergency_phone };
}
