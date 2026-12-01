import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { HideAppChrome, MascotNote } from "./screen-parts";

/**
 * M1b · เข้าแล้วไม่พบนักเรียน (Figma 219:728): signed in, but no student is linked and nothing is waiting. Full screen
 * like the sign-in page: register (red) and "switch account" (signs out, then back to sign-in).
 */
export async function NoStudentScreen({ email }: { email: string }) {
  const [tp, t, ts, tApp] = await Promise.all([
    getTranslations("portal"),
    getTranslations("portal.noStudent"),
    getTranslations("portal.signIn"),
    getTranslations("app"),
  ]);
  return (
    <div className="-mx-5 -my-4 flex flex-1 flex-col">
      <HideAppChrome />
      <div className="min-h-10 flex-1" />
      <div className="flex w-full flex-col items-start gap-7 px-7">
        <BrandLogo alt={tApp("logoAlt")} priority className="h-[79px]" />
        <div className="grid w-full gap-2.5">
          <h1 className="text-[1.875rem] leading-[1.35] text-foreground">{t("title")}</h1>
          <p className="text-body text-muted-foreground">{t("body")}</p>
        </div>
        <MascotNote title={ts("newTitle")} body={ts("newBody")} />
      </div>
      <div className="min-h-10 flex-1" />
      <div className="flex w-full flex-col gap-3 px-7 pb-10">
        <Button asChild size="lg" className="w-full">
          <Link href="/register">{tp("registerNew")}</Link>
        </Button>
        <form action="/auth/signout" method="post" className="flex flex-wrap items-center justify-center gap-x-1 text-center text-meta text-muted-foreground">
          <span className="break-all">{t("signedInAs", { email })}</span>
          <span aria-hidden>·</span>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-md px-1 font-medium underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            {t("switchAccount")}
          </button>
        </form>
      </div>
    </div>
  );
}
