import { z } from "zod";
import { FIRST_BIRTH_DATE, isAdult } from "./age";

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));
const phone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^0\d{8,9}$/));
const optionalPhone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.union([z.literal(""), z.string().regex(/^0\d{8,9}$/)]));

/** Asked of every student. The field names of the form double as error keys in register.json. */
const studentFields = {
  branch_id: z.guid(),
  first_name: text(100),
  last_name: text(100),
  first_name_en: text(100),
  last_name_en: text(100),
  nickname: optionalText(50),
  birth_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((v) => !Number.isNaN(Date.parse(v)) && v >= FIRST_BIRTH_DATE && Date.parse(v) <= Date.now()),
  gender: z.enum(["", "male", "female"]).transform((v) => (v === "" ? null : v)),
  height_cm: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 50 && v <= 250)),
  medical_notes: optionalText(1000),
  pdpa_consent: z.literal("on"),
  health_consent: z.literal("on").optional(),
  publish_consent: z.literal("on").optional(),
};

/** A child: one guardian, and a second one if the parent opened that block. */
const guardianFields = {
  guardian_name: text(200),
  relation: text(50),
  phone1: phone,
  phone2: optionalPhone,
  phone3: optionalPhone,
  guardian2_name: z.string().trim().max(200),
  guardian2_relation: z.string().trim().max(50),
  guardian2_phone: optionalPhone,
};
const SECOND_GUARDIAN = ["guardian2_name", "guardian2_relation", "guardian2_phone"] as const;

/** 20 or older: the student's own number and somebody to call in an emergency. */
const adultFields = { phone, emergency_name: text(200), emergency_phone: phone };

/** Who can be reached: the part of the payload that `_check_contacts` and `approve_registration` read. */
interface Contacts {
  guardians: { full_name: string; relation: string; phones: string[] }[];
  phone?: string;
  emergency_name?: string;
  emergency_phone?: string;
}

/** `when`: checked even if another field is wrong, so every problem is on screen at once. */
const markAt = (field: string) => ({ path: [field], when: () => true });
const noteHasConsent = (v: { medical_notes: string | null; health_consent?: "on" }) => !v.medical_notes || v.health_consent === "on";
/** An untouched second block is fine; once something is in it, every box has to be filled. */
const filledOrUnused = (field: (typeof SECOND_GUARDIAN)[number]) => (v: Record<(typeof SECOND_GUARDIAN)[number], string>) =>
  v[field] !== "" || SECOND_GUARDIAN.every((k) => v[k] === "");

const childSchema = z
  .object({ ...studentFields, ...guardianFields })
  .refine(noteHasConsent, markAt("health_consent"))
  .refine(filledOrUnused("guardian2_name"), markAt("guardian2_name"))
  .refine(filledOrUnused("guardian2_relation"), markAt("guardian2_relation"))
  .refine(filledOrUnused("guardian2_phone"), markAt("guardian2_phone"))
  .transform((v) => {
    const { guardian_name, relation, phone1, phone2, phone3, guardian2_name, guardian2_relation, guardian2_phone, ...student } = v;
    const contacts: Contacts = {
      guardians: [{ full_name: guardian_name, relation, phones: [phone1, phone2, phone3].filter((p) => p !== "") }],
    };
    if (guardian2_name !== "") {
      contacts.guardians.push({ full_name: guardian2_name, relation: guardian2_relation, phones: [guardian2_phone] });
    }
    return { ...student, contacts };
  });

const adultSchema = z
  .object({ ...studentFields, ...adultFields })
  .refine(noteHasConsent, markAt("health_consent"))
  .transform(({ phone: own, emergency_name, emergency_phone, ...student }) => {
    const contacts: Contacts = { guardians: [], phone: own, emergency_name, emergency_phone };
    return { ...student, contacts };
  });

/**
 * The rules for a student born on this date: from 20 years old the contacts are other fields, and what the form
 * still holds of the other version is dropped.
 */
export const registrationSchema = (birthDate: string): typeof childSchema | typeof adultSchema =>
  isAdult(birthDate) ? adultSchema : childSchema;

type FormField = keyof typeof studentFields | keyof typeof guardianFields | keyof typeof adultFields;
/** Every field of both versions, without the photo. */
export const FORM_FIELDS = Object.keys({ ...studentFields, ...guardianFields, ...adultFields }) as FormField[];

const CHECKBOXES = new Set<string>(["pdpa_consent", "health_consent", "publish_consent"]);

/** The form's text fields as the schema reads them (an unticked box is absent). Used on screen and on the server. */
export function formValues(data: FormData): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const key of FORM_FIELDS) {
    const value = data.get(key);
    if (typeof value === "string") raw[key] = value;
    else if (!CHECKBOXES.has(key)) raw[key] = "";
  }
  return raw;
}

/** Optional student photo (a File entry, checked separately from the string fields). Matches bucket `student-photos`. */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
} as const;
export type PhotoType = keyof typeof PHOTO_TYPES;
export const PHOTO_ACCEPT = [...Object.keys(PHOTO_TYPES), ".heic"].join(",");

/** MIME type of an allowed photo, or null. Some browsers send HEIC with an empty type, so fall back to the name. */
export function photoType(file: { type: string; name: string }): PhotoType | null {
  if (file.type in PHOTO_TYPES) return file.type as PhotoType;
  if (file.type === "" && /\.heic$/i.test(file.name)) return "image/heic";
  return null;
}

export type RegistrationField = FormField | "photo";

export type RegisterResult =
  | { ok: true; data: { id: string } }
  | { ok: false; code: "INVALID_INPUT"; fields: RegistrationField[] }
  | { ok: false; code: "UPLOAD_FAILED"; fields: ["photo"] }
  | { ok: false; code: string; fields?: undefined };
