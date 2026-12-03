import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand";

// Public page (see isPublicPath in lib/supabase/middleware.ts): parents read it before they sign in.
const SECTIONS = ["purposes", "data", "processors", "transfer", "retention", "rights", "children", "contact"] as const;
const WITH_BODY = new Set<(typeof SECTIONS)[number]>(["processors", "transfer", "retention", "rights", "children", "contact"]);
const WITH_ITEMS = new Set<(typeof SECTIONS)[number]>(["purposes", "data", "processors", "retention", "rights"]);

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("title") };
}

/** Privacy notice in the parent's phone column: same paper, card and type scale as the sign-in screen (M1). */
export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  const tApp = await getTranslations("app");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 bg-background px-5 py-8">
      <Link href="/login" className="w-fit rounded-md" aria-label={t("back")}>
        <BrandLogo alt={tApp("logoAlt")} priority className="h-12" />
      </Link>
      <div className="grid gap-1">
        <h1 className="text-title-sm text-foreground">{t("title")}</h1>
        <p className="text-label text-muted-foreground">{t("updated", { date: t("updatedDate") })}</p>
      </div>
      <article className="flex flex-col gap-6 rounded-xl border bg-card p-5 text-label leading-relaxed">
        <p>{t("intro")}</p>
        {SECTIONS.map((key) => (
          <section key={key} id={key} className="flex flex-col gap-2">
            <h2 className="font-sans text-[1.0625rem] font-semibold">{t(`sections.${key}.title`)}</h2>
            {WITH_BODY.has(key) ? <p>{t(`sections.${key}.body`)}</p> : null}
            {WITH_ITEMS.has(key) ? (
              <ul className="list-disc space-y-1 pl-5">
                {(t.raw(`sections.${key}.items`) as string[]).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </article>
      <Link
        href="/login"
        className="inline-flex min-h-11 w-fit items-center gap-1 text-label font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-[18px]" aria-hidden /> {t("back")}
      </Link>
    </main>
  );
}
