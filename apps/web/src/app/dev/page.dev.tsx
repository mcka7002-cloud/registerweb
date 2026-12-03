import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { NightlyForm } from "@/features/devtools/components/nightly-form";
import { OpenLink } from "@/features/devtools/components/open-link";
import { SetupList } from "@/features/devtools/components/setup-list";
import { StepList } from "@/features/devtools/components/step-list";
import { devToolsEnabled } from "@/features/devtools/enabled";
import { loadDemoScripts } from "@/features/devtools/queries";
import { SIGNED_IN_USERS } from "@/features/devtools/roles";
import { todayInBangkok } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("devtools"))("title") };
}

/** Local test panel (docs/superpowers/specs/2026-12-03-test-panel-design.md). Only `next dev` has this route. */
export default async function TestPanelPage() {
  if (!devToolsEnabled()) notFound();
  const [t, scripts, requestHeaders] = await Promise.all([getTranslations("devtools"), loadDemoScripts(), headers()]);
  const port = requestHeaders.get("host")?.split(":")[1] ?? "";
  const tomorrow = todayInBangkok(new Date(Date.now() + 86_400_000));

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<StatusPill tone="warn">{t("localOnly")}</StatusPill>}
      />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t("users.title")}</CardTitle>
          <CardDescription>{t("users.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {SIGNED_IN_USERS.map((user) => (
            <OpenLink key={user} user={user} port={port} size="default">
              {t(`users.${user}`)}
            </OpenLink>
          ))}
        </CardContent>
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("setups.title")}</CardTitle>
              <CardDescription>{t("setups.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <SetupList port={port} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("nightly.title")}</CardTitle>
              <CardDescription>{t("nightly.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <NightlyForm defaultDate={tomorrow} />
            </CardContent>
          </Card>
        </div>
        <StepList scripts={scripts} port={port} />
      </div>
    </main>
  );
}
