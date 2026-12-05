import { ageOn } from "@registerweb/domain";
import { todayInBangkok } from "@/lib/utils";

/** From this age a student signs up without a guardian. The database has the same age in `_is_adult`. */
const ADULT_AGE = 20;
/** Also keeps a year that is still being typed ("0199-03-12") from counting as a very old person. */
export const FIRST_BIRTH_DATE = "1900-01-01";

/** 20 or older on `today` (Bangkok). False for an empty or impossible birth date: the form then asks for a guardian. */
export function isAdult(birthDate: string | null | undefined, today: string = todayInBangkok()): boolean {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate < FIRST_BIRTH_DATE) return false;
  return ageOn(birthDate, today) >= ADULT_AGE;
}
