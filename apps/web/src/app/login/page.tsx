import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ErrorBox, MascotNote, Phrases } from "@/features/portal/components/screen-parts";
import { getMe, homePathFor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { devSignIn } from "./actions";
import { GoogleSignInButton } from "./google-button";

/** M1 · เข้าสู่ระบบ (Figma 186:146): logo, headline, mascot note, and the Google button pinned to the bottom. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await getMe();
  if (me) redirect(homePathFor(me.role));

  // Signed in but no profile row: let the user sign out instead of looping.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await searchParams;
  const [t, tp, tApp] = await Promise.all([getTranslations("auth"), getTranslations("portal.signIn"), getTranslations("app")]);
  const devLogin = process.env.NEXT_PUBLIC_DEV_LOGIN === "1";
  const errorText =
    error === "credentials" ? t("invalidCredentials") : error === "oauth" ? t("oauthFailed") : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-background">
      <div className="min-h-10 flex-1" />
      <div className="flex w-full flex-col items-start gap-7 px-7">
        <BrandLogo alt={tApp("logoAlt")} priority className="h-[79px]" />
        <div className="grid w-full gap-2.5">
          <h1 className="text-[1.875rem] leading-[1.35] text-foreground">
            <Phrases text={tp("headline")} />
          </h1>
          <p className="text-body text-muted-foreground">{tp("lead")}</p>
        </div>
        <MascotNote title={tp("newTitle")} body={tp("newBody")} />
      </div>
      <div className="min-h-10 flex-1" />
      <div className="flex w-full flex-col gap-3 px-7 pb-10">
        {errorText ? <ErrorBox title={tp("errorTitle")} body={errorText} /> : null}

        {user ? (
          <>
            <p className="text-body">{t("noProfile")}</p>
            <SignOutButton className="[&_button]:min-h-13 [&_button]:w-full [&_button]:rounded-lg [&_button]:text-body" />
          </>
        ) : (
          <GoogleSignInButton />
        )}
        <p className="text-center text-meta text-muted-foreground">{tp("googleHint")}</p>
        <Link
          href="/privacy"
          className="mx-auto inline-flex min-h-11 items-center px-2 text-meta text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {tp("privacy")}
        </Link>

        {devLogin && !user ? (
          <details className="group rounded-xl border bg-card">
            <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 text-meta font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
              {tp("devTitle")}
            </summary>
            <form action={devSignIn} className="grid gap-4 border-t p-4">
              <Field label={t("email")} htmlFor="email">
                <Input id="email" name="email" type="email" autoComplete="username" required />
              </Field>
              <Field label={t("password")} htmlFor="password">
                <Input id="password" name="password" type="password" autoComplete="current-password" required />
              </Field>
              <Button type="submit" variant="outline" size="lg">
                {t("submit")}
              </Button>
            </form>
          </details>
        ) : null}
      </div>
    </main>
  );
}
