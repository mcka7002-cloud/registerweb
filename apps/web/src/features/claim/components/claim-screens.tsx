import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { BrandLogo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Phrases } from "@/features/portal/components/screen-parts";
import type { Me } from "@/lib/auth";
import { claimPath } from "../details";

/** App bar of M8, like the parent's own pages; signing out here keeps the link (see claim/[token]/signout). */
export async function ClaimBar({ me, token }: { me: Me; token: string }) {
  const t = await getTranslations();
  return (
    <header className="sticky top-0 z-40 border-b bg-card">
      <div className="mx-auto flex max-w-xl items-center gap-3 py-2.5 pr-3 pl-5">
        <BrandLogo alt={t("app.logoAlt")} priority className="h-[33px]" />
        <div className="min-w-0 flex-1 text-right text-meta leading-normal">
          <p className="truncate font-medium">{me.fullName || me.email}</p>
          <p className="truncate text-muted-foreground">{t(`roles.${me.role}`)}</p>
        </div>
        <form action={`${claimPath(token)}/signout`} method="post">
          <button
            type="submit"
            aria-label={t("claim.link.switchAccount")}
            title={t("claim.link.switchAccount")}
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            <LogOut className="size-5" aria-hidden />
          </button>
        </form>
      </div>
    </header>
  );
}

/** Full-screen message like the sign-in page (M8b): logo, headline, text, and the way on at the bottom. */
async function Notice({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  const t = await getTranslations("app");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col">
      <div className="min-h-10 flex-1" />
      <div className="flex w-full flex-col items-start gap-7 px-7">
        <BrandLogo alt={t("logoAlt")} priority className="h-[79px]" />
        <div className="grid w-full gap-2.5">
          <h1 className="text-[1.875rem] leading-[1.35]">
            <Phrases text={title} />
          </h1>
          <p className="text-body text-muted-foreground">
            <Phrases text={body} />
          </p>
        </div>
      </div>
      <div className="min-h-10 flex-1" />
      <div className="flex w-full flex-col gap-3 px-7 pb-10">{children}</div>
    </main>
  );
}

async function SignedInAs({ email }: { email: string }) {
  const t = await getTranslations("claim.link");
  return (
    <form
      action="/auth/signout"
      method="post"
      className="flex flex-wrap items-center justify-center gap-x-1 text-center text-meta text-muted-foreground"
    >
      <span className="break-all">{t("signedInAs", { email })}</span>
      <span aria-hidden>·</span>
      <button
        type="submit"
        className="inline-flex min-h-11 items-center rounded-md px-1 font-medium underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        {t("switchAccount")}
      </button>
    </form>
  );
}

/** M8b: used, expired, or not a QR of the school. */
export async function ClaimInvalid({ email }: { email: string }) {
  const t = await getTranslations("claim");
  return (
    <Notice title={t("invalid.title")} body={t("invalid.body")}>
      <Button asChild size="lg" className="w-full">
        <Link href="/portal">{t("link.toPortal")}</Link>
      </Button>
      <SignedInAs email={email} />
    </Notice>
  );
}

/** The database did not answer: the QR is still good, so this must not look like M8b. */
export async function ClaimUnavailable({ token, email }: { token: string; email: string }) {
  const t = await getTranslations("claim.unavailable");
  return (
    <Notice title={t("title")} body={t("body")}>
      <Button asChild size="lg" className="w-full">
        {/* a full load, not the cached page */}
        <a href={claimPath(token)}>{t("retry")}</a>
      </Button>
      <SignedInAs email={email} />
    </Notice>
  );
}

/** A teacher, admin or the check-in iPad opened the link: only a parent's own account can be linked. */
export async function ClaimStaff({ me, token }: { me: Me; token: string }) {
  const t = await getTranslations();
  return (
    <Notice title={t("claim.staff.title")} body={t("claim.staff.body", { role: t(`roles.${me.role}`) })}>
      <form action={`${claimPath(token)}/signout`} method="post">
        <Button type="submit" size="lg" className="w-full">
          {t("claim.staff.signOut")}
        </Button>
      </form>
      <Button asChild variant="secondary" size="lg" className="w-full">
        <Link href="/">{t("claim.staff.home")}</Link>
      </Button>
      <p className="text-center text-meta break-all text-muted-foreground">{t("claim.link.signedInAs", { email: me.email })}</p>
    </Notice>
  );
}
