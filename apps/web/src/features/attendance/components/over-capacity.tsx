import { getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/status-pill";

/** "เกิน 2 คน": more students than the class should take. Booking is never blocked by it (คำถาม Story 33, 67). */
export async function OverCapacity({ booked, capacity }: { booked: number; capacity: number | null }) {
  if (capacity === null || booked <= capacity) return null;
  const t = await getTranslations("attendance");
  return <StatusPill tone="warn">{t("overCapacity", { count: booked - capacity, capacity })}</StatusPill>;
}
