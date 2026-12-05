import { addDays, toEpochDay, type IsoDate } from "./dates";

/** ประเภทคลาส ตรงกับ enum public.class_type (ลำดับที่แสดงบนหน้าจอ) */
export const CLASS_TYPES = ["basic", "athletes", "poomsae", "run"] as const;
export type ClassType = (typeof CLASS_TYPES)[number];

/** จันทร์ของสัปดาห์นั้น · เพดานครั้งต่อสัปดาห์นับจันทร์ถึงอาทิตย์ (ฐานข้อมูลตรวจซ้ำใน book_sessions) */
export function weekStart(d: IsoDate): IsoDate {
  // 1970-01-01 เป็นวันพฤหัสบดี
  const weekday = (((toEpochDay(d) + 3) % 7) + 7) % 7;
  return addDays(d, -weekday);
}

/** อายุเต็มปี ณ วันที่กำหนด */
export function ageOn(birth: IsoDate, on: IsoDate): number {
  return Number(on.slice(0, 4)) - Number(birth.slice(0, 4)) - (on.slice(5) < birth.slice(5) ? 1 : 0);
}

/** อายุตรงช่วงของคลาสไหม (null = ไม่จำกัด) · ใช้เตือนครูเท่านั้น ครูจองข้ามช่วงอายุได้ */
export function ageFits(age: number, min: number | null, max: number | null): boolean {
  return (min === null || age >= min) && (max === null || age <= max);
}
