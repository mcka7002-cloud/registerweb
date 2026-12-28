import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatThaiDate } from "@/lib/utils";
import { shortDay } from "../dates";
import type { MakeupRight } from "../queries";
import { BookMakeupDialog } from "./book-makeup-dialog";

/** "สิทธิ์ชดเชย": open rights first with their last day, then used and expired ones. */
export async function RightsCard({ rights, studentId, staff = false }: { rights: MakeupRight[]; studentId: string; staff?: boolean }) {
  if (rights.length === 0) return null;
  const t = await getTranslations("makeup");
  const open = rights.filter((r) => r.state === "open");
  const shown = [...open, ...rights.filter((r) => r.state !== "open").slice(0, 3)];
  return (
    <Card className="gap-1 p-5">
      <h2 className="font-sans text-[1.0625rem] font-semibold">{t("rights")}</h2>
      <p className="text-meta text-muted-foreground">{t("rightsOpen", { count: open.length })}</p>
      <ul className="divide-y">
        {shown.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-label font-medium">{t(`source.${r.source}`, { date: shortDay(r.class_date) })}</span>
              {r.source === "staff" && r.reason ? (
                <span className="block text-meta text-muted-foreground">
                  {staff && r.granted_by ? t("grantedBy", { name: r.granted_by, reason: r.reason }) : r.reason}
                </span>
              ) : null}
              <span className="block text-meta text-muted-foreground">
                {r.state === "open"
                  ? t("until", { date: formatThaiDate(r.deadline) })
                  : r.state === "used" && r.used_date
                    ? t("usedOn", { date: shortDay(r.used_date) })
                    : t("expired")}
              </span>
            </span>
            {r.state !== "open" ? null : staff ? (
              <BookMakeupDialog rightId={r.id} />
            ) : (
              <Button asChild size="lg">
                <Link href={`/portal/makeup/${r.id}?s=${studentId}`}>{t("choose")}</Link>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
