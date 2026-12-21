import { QueryLink } from "@/components/pending-nav";
import { ChevronLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

/**
 * Back header for a focus page (Figma M3–M5 "Top bar", T2, T3): 44 px back button + SemiBold 17 title on white.
 * Rendering it hides the phone app bar and tab bar (globals.css, `data-focus-page`), so the page owns the screen.
 * It sits at the top of <main>; the negative margins cancel main's padding so it spans edge to edge.
 * Staff pages show it below lg only (`desktopHidden`) and keep their PageHeader for the desktop sidebar layout.
 */
export async function FocusHeader({
  title,
  backHref,
  desktopHidden = false,
  className,
}: {
  title: React.ReactNode;
  backHref: string;
  desktopHidden?: boolean;
  className?: string;
}) {
  const t = await getTranslations("actions");
  return (
    <header
      data-focus-page
      className={cn(
        "sticky top-0 z-40 -mx-5 -mt-4 mb-4 flex items-center gap-1 border-b bg-card py-2 pr-4 pl-2 print:hidden",
        desktopHidden && "lg:hidden",
        className,
      )}
    >
      <QueryLink
        scope="page"
        href={backHref}
        aria-label={t("back")}
        className="flex size-11 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <ChevronLeft className="size-[22px]" aria-hidden />
      </QueryLink>
      <h1 className="min-w-0 flex-1 truncate font-sans text-card-title font-semibold">{title}</h1>
    </header>
  );
}
