import { z } from "zod";
import { CONSENT_VERSION } from "@/features/register/consent";

/** Middleware sends exactly this path back after signing in (`CLAIM_PATH` in lib/supabase/middleware.ts). */
export const isClaimToken = (token: string) => /^[0-9a-f]{32}$/.test(token);
export const claimPath = (token: string) => `/claim/${token}`;

/** What `claim_info` tells before the account is linked: no birth date, no health data. */
export interface ClaimInfo {
  name: string;
  nickname: string | null;
  branch: string;
  belt_rank_id: number;
  /** 20 or older: learns on their own, so an own phone and an emergency contact instead of a guardian. */
  adult: boolean;
  needs_names: boolean;
  needs_consent: boolean;
}

/** Form fields in the order they stand on the page. `phone` is the parent's, or the adult student's own. */
export const CLAIM_FIELDS = [
  "first_name_en",
  "last_name_en",
  "nickname",
  "medical_notes",
  "health",
  "guardian_name",
  "relation",
  "phone",
  "emergency_name",
  "emergency_phone",
  "pdpa",
  "publish",
] as const;
export type ClaimField = (typeof CLAIM_FIELDS)[number];

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || undefined);
const phone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^0\d{8,9}$/));

const names = z.object({ first_name_en: text(100), last_name_en: text(100) });
const nickname = z.object({ nickname: optionalText(50) });
const guardian = z.object({ guardian_name: text(200), relation: text(50), phone });
const self = z.object({ phone, emergency_name: text(200), emergency_phone: phone });
const consent = z
  .object({ medical_notes: optionalText(1000), health: z.string(), pdpa: z.literal("on"), publish: z.string() })
  .refine((v) => !v.medical_notes || v.health === "on", {
    path: ["health"],
    // Also when another field is wrong: the parent sees every problem at once.
    when: () => true,
  });

export interface ClaimDetails {
  first_name_en?: string;
  last_name_en?: string;
  nickname?: string;
  phone?: string;
  emergency_name?: string;
  emergency_phone?: string;
  medical_notes?: string;
  guardian?: { full_name: string; relation: string; phones: string[] };
  pdpa?: true;
  health?: boolean;
  publish?: boolean;
  version?: string;
}

/**
 * The form as `claim_student` takes it: only what the form asks for this student (`info`), so a field that is hidden
 * cannot be sent. Otherwise the fields that are wrong. The database checks again.
 */
export function claimDetails(
  form: Partial<Record<ClaimField, string>>,
  info: ClaimInfo,
): { ok: true; details: ClaimDetails } | { ok: false; fields: ClaimField[] } {
  const raw = Object.fromEntries(CLAIM_FIELDS.map((f) => [f, form[f] ?? ""])) as Record<ClaimField, string>;
  const wrong = new Set<PropertyKey>();
  const read = <T>(schema: z.ZodType<T>): Partial<T> => {
    const r = schema.safeParse(raw);
    if (r.success) return r.data;
    r.error.issues.forEach((i) => wrong.add(i.path[0]));
    return {};
  };

  const details: ClaimDetails = {};
  if (info.needs_names) Object.assign(details, read(names));
  if (!info.nickname) Object.assign(details, read(nickname));
  if (info.adult) {
    Object.assign(details, read(self));
  } else {
    const g = read(guardian);
    if (g.guardian_name && g.relation && g.phone) {
      details.guardian = { full_name: g.guardian_name, relation: g.relation, phones: [g.phone] };
    }
  }
  if (info.needs_consent) {
    const c = read(consent);
    Object.assign(details, {
      medical_notes: c.medical_notes,
      pdpa: true,
      health: c.health === "on",
      publish: c.publish === "on",
      version: CONSENT_VERSION,
    });
  }

  if (wrong.size > 0) return { ok: false, fields: CLAIM_FIELDS.filter((f) => wrong.has(f)) };
  return { ok: true, details };
}

const CODE_FIELDS: Record<string, ClaimField[]> = {
  FIELDS_REQUIRED: ["first_name_en", "last_name_en"],
  GUARDIAN_REQUIRED: ["guardian_name", "relation", "phone"],
  EMERGENCY_REQUIRED: ["phone", "emergency_name", "emergency_phone"],
  PDPA_REQUIRED: ["pdpa"],
  HEALTH_CONSENT_REQUIRED: ["health"],
};

/** Which fields a refusal of `claim_student` is about; none for the ones about the QR or the account. */
export const fieldsForCode = (code: string): ClaimField[] => CODE_FIELDS[code] ?? [];
