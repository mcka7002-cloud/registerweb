import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { QueryLink } from "@/components/pending-nav";
import { cn } from "@/lib/utils";
import type { PortalStudent } from "../queries";

/**
 * M2 student switcher: one pill per student (chosen = ink fill, white SemiBold 15; others = white with a line,
 * ink-2 Medium 15), then "+ เพิ่ม" to register another student. Pills are links (`/portal?s=<id>`), so the server
 * renders the chosen student and the back button works.
 */
export async function StudentSwitcher({ students, currentId }: { students: PortalStudent[]; currentId: string }) {
  const t = await getTranslations("portal.switcher");
  return (
    <nav
      aria-label={t("label")}
      className="-mx-5 -my-1 overflow-x-auto px-5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex w-max items-center gap-2">
        {students.map((s) => {
          const active = s.id === currentId;
          return (
            <li key={s.id}>
              <QueryLink
                href={`/portal?s=${s.id}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full px-4 text-label whitespace-nowrap focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                  active
                    ? "bg-foreground font-semibold text-primary-foreground"
                    : "border bg-card font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {s.nickname || s.fullName}
              </QueryLink>
            </li>
          );
        })}
        <li>
          <Link
            href="/register"
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-label font-medium whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            <UserPlus className="size-[18px]" aria-hidden />
            {t("add")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
