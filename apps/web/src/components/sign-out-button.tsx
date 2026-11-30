import { LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Posts to /auth/signout, which clears the session and redirects to /login.
 * `icon` = the log-out glyph only (sidebar user row, phone app bar, 44 px target); `button` = outlined with a label.
 */
export async function SignOutButton({ className, variant = "button" }: { className?: string; variant?: "icon" | "button" }) {
  const t = await getTranslations("auth");
  return (
    <form action="/auth/signout" method="post" className={className}>
      {variant === "icon" ? (
        <button
          type="submit"
          aria-label={t("signOut")}
          title={t("signOut")}
          className={cn(
            "flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
          )}
        >
          <LogOut className="size-5" aria-hidden />
        </button>
      ) : (
        <Button type="submit" variant="outline">
          <LogOut />
          {t("signOut")}
        </Button>
      )}
    </form>
  );
}
