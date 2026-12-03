import { createClient } from "@/lib/supabase/server";
import { CONSENT_LOG_COLS, consentStates, type ConsentState } from "./consent";

/** The three consents of a student. RLS: the linked parent and staff of the branch; anyone else gets an empty list. */
export async function getStudentConsents(studentId: string): Promise<ConsentState[]> {
  const supabase = await createClient();
  const [studentRes, logRes] = await Promise.all([
    supabase.from("students").select("pdpa_consent_at, health_consent_at, publish_consent").eq("id", studentId).maybeSingle(),
    supabase.from("consent_log").select(CONSENT_LOG_COLS).eq("student_id", studentId),
  ]);
  if (studentRes.error) console.error("[getStudentConsents] student", studentRes.error);
  if (logRes.error) console.error("[getStudentConsents] log", logRes.error);
  const s = studentRes.data;
  if (!s) return [];
  return consentStates(logRes.data ?? [], {
    pdpa: { granted: s.pdpa_consent_at != null, at: s.pdpa_consent_at },
    health: { granted: s.health_consent_at != null, at: s.health_consent_at },
    publish: { granted: s.publish_consent, at: null },
  });
}
