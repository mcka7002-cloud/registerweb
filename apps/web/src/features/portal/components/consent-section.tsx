import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { ConsentMeta } from "@/features/register/components/consent-meta";
import { consentAnswer, type ConsentState } from "@/features/register/consent";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";
import { ConsentButton } from "./consent-button";

/**
 * M7 "ความยินยอม" for one child: health data and publishing name and photo, each with its state, date and text version,
 * and the button that changes it. The general consent is not here: it goes through the contact on /privacy.
 */
export async function ConsentSection({ studentId, adult, consents }: { studentId: string; adult: boolean; consents: ConsentState[] }) {
  const t = await getTranslations("portal.consent");
  const shown = consents.flatMap((c) => (c.kind === "pdpa" ? [] : [{ ...c, kind: c.kind }]));
  if (shown.length === 0) return null;

  return (
    <Card className="gap-2 p-5">
      <h2 id="consent-title" className="font-sans text-[1.0625rem] font-semibold">
        {t("title")}
      </h2>
      <ul className="grid gap-5 pt-1" aria-labelledby="consent-title">
        {shown.map((c) => {
          const when = c.granted ? "grantedOn" : c.withdrawn ? "withdrawnOn" : "declinedOn";
          const meta = [
            c.granted ? t(`${c.kind}.on`) : t(`${c.kind}.off`),
            c.at ? t(when, { date: formatThaiDate(todayInBangkok(new Date(c.at))) }) : null,
            c.version ? t("version", { version: c.version }) : consentAnswer(c) === "unknown" ? null : t("noVersion"),
          ];
          return (
            <li key={c.kind} className="grid justify-items-start gap-1.5">
              <div className="flex w-full items-center gap-3">
                <h3 className="min-w-0 flex-1 font-sans text-label font-medium">{t(`${c.kind}.title`)}</h3>
                <StatusPill tone={c.granted ? "ok" : "neutral"}>{t(consentAnswer(c))}</StatusPill>
              </div>
              <ConsentMeta parts={meta} />
              <ConsentButton studentId={studentId} kind={c.kind} granted={c.granted} adult={adult} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
