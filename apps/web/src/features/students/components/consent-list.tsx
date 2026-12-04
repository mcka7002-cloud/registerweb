import { getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/status-pill";
import { ConsentMeta } from "@/features/register/components/consent-meta";
import { consentAnswer, type ConsentState } from "@/features/register/consent";
import { formatThaiDate, formatThaiDateTimeText, todayInBangkok } from "@/lib/utils";

/**
 * The three consents for staff: state, date and text version, and the paper form they came from.
 * D3b (`student`) writes the date under each one. D4b (`application`) writes one line under all three while they were
 * given together, and one each after the parent changed something.
 */
export async function ConsentList({ consents, on }: { consents: ConsentState[]; on: "student" | "application" }) {
  const t = await getTranslations("students.consent");
  const first = consents[0];
  const together =
    on === "application" && consents.every((c) => c.at === first?.at && c.version === first?.version && !c.note && !c.withdrawn);

  const meta = (c: ConsentState, withTime = false) => {
    const date = c.at ? (withTime ? formatThaiDateTimeText(c.at) : formatThaiDate(todayInBangkok(new Date(c.at)))) : null;
    return [
      date && c.withdrawn ? t("withdrawnOn", { date }) : date,
      c.version ? t("version", { version: c.version }) : consentAnswer(c) === "unknown" ? null : t("noVersion"),
      c.note ? t("source", { note: c.note }) : null,
    ];
  };

  return (
    <div>
      <ul>
        {consents.map((c) => (
          <li key={c.kind} className="py-[7px]">
            <div className="flex items-center gap-3 text-label">
              <span className="min-w-0 flex-1 text-muted-foreground">{t(`${on}.${c.kind}`)}</span>
              <StatusPill tone={c.granted ? "ok" : "neutral"}>{t(consentAnswer(c))}</StatusPill>
            </div>
            {together ? null : <ConsentMeta parts={meta(c)} />}
          </li>
        ))}
      </ul>
      {together && first ? <ConsentMeta parts={meta(first, true)} /> : null}
    </div>
  );
}
