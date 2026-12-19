"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import type { Json } from "@/lib/database.types";
import { putFile } from "@/lib/files/store";
import { reportError } from "@/lib/report-error";
import { callRpc } from "@/lib/rpc";
import { createClient } from "@/lib/supabase/server";
import { CONSENT_VERSION } from "./consent";
import {
  formValues,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  photoType,
  registrationSchema,
  type RegisterResult,
  type RegistrationField,
} from "./schema";

/** The database has the same rules (triggers `registrations_health` and `registrations_contacts`): what to mark for each. */
const DB_REFUSALS: Record<string, RegistrationField[]> = {
  HEALTH_CONSENT_REQUIRED: ["health_consent"],
  GUARDIAN_REQUIRED: ["guardian_name", "relation", "phone1"],
  EMERGENCY_REQUIRED: ["phone", "emergency_name", "emergency_phone"],
  FIELDS_REQUIRED: ["birth_date"],
};

/** Inserts a pending registration for the signed-in account (RLS policy `registrations_insert`). */
export async function submitRegistration(_prev: RegisterResult | null, formData: FormData): Promise<RegisterResult> {
  const me = await requireRole();

  const raw = formValues(formData);

  // An empty file input arrives as a File with size 0: treat it as "no photo".
  const photoEntry = formData.get("photo");
  const photo = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null;
  const photoMime = photo ? photoType(photo) : null;
  const photoInvalid = photo != null && (photoMime == null || photo.size > PHOTO_MAX_BYTES);

  const parsed = registrationSchema(raw.birth_date).safeParse(raw);
  if (!parsed.success || photoInvalid) {
    const fields: RegistrationField[] = parsed.success
      ? []
      : [...new Set(parsed.error.issues.map((i) => i.path[0] as RegistrationField))];
    if (photoInvalid) fields.push("photo");
    return { ok: false, code: "INVALID_INPUT", fields };
  }
  const f = parsed.data;
  const supabase = await createClient();

  // Upload first, into the applicant's own folder (approve_registration only copies paths from that folder).
  let photo_path: string | null = null;
  if (photo && photoMime) {
    const path = `${me.id}/${crypto.randomUUID()}.${PHOTO_TYPES[photoMime]}`;
    try {
      await putFile("student-photos", path, new File([photo], photo.name, { type: photoMime }));
    } catch (err) {
      console.error("[submitRegistration] photo upload failed", err);
      return { ok: false, code: "UPLOAD_FAILED", fields: ["photo"] };
    }
    photo_path = path;
  }

  // Keys match what approve_registration reads from payload.
  const payload = {
    first_name: f.first_name,
    last_name: f.last_name,
    first_name_en: f.first_name_en,
    last_name_en: f.last_name_en,
    nickname: f.nickname,
    birth_date: f.birth_date,
    gender: f.gender,
    height_cm: f.height_cm,
    medical_notes: f.medical_notes,
    photo_path,
    ...f.contacts,
  } satisfies Json;

  // From the QR of "นักเรียนเดิม": the database takes the names and branch from the entry and uses the link up.
  const invite = formData.get("invite_token");
  if (typeof invite === "string" && invite !== "") {
    const res = await callRpc<{ id: string }>("submit_kiosk_registration", {
      p_token: invite,
      p_payload: payload,
      p_health: f.health_consent === "on",
      p_publish: f.publish_consent === "on",
      p_version: CONSENT_VERSION,
    });
    if (!res.ok) {
      const fields = DB_REFUSALS[res.code];
      return fields ? { ok: false, code: "INVALID_INPUT", fields } : { ok: false, code: res.code };
    }
    revalidatePath("/register");
    // From the server: the link is used up now, so this page, rendered again, would say the QR no longer works.
    redirect(`/register/sent/${res.data.id}?old=1`);
  }

  const { data, error } = await supabase
    .from("registrations")
    .insert({
      branch_id: f.branch_id,
      account_id: me.id,
      payload,
      pdpa_consent: true,
      health_consent: f.health_consent === "on",
      publish_consent: f.publish_consent === "on",
      consent_version: CONSENT_VERSION,
      status: "pending",
    })
    .select("id")
    .single();

  const refused = error ? DB_REFUSALS[error.message] : undefined;
  if (refused) return { ok: false, code: "INVALID_INPUT", fields: refused };
  if (error || !data) {
    console.error("[submitRegistration] insert failed", error);
    await reportError("registrations:insert", error?.code || "UNKNOWN");
    return { ok: false, code: "UNKNOWN" };
  }

  revalidatePath("/register");
  return { ok: true, data: { id: data.id } };
}
