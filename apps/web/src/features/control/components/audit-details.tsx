import { getTranslations } from "next-intl/server";
import { AUDIT_FIELDS, type AuditField } from "../audit";
import { changeParts, factText, subjectText, type AuditNames, type AuditPart } from "../audit-text";
import type { AuditRow } from "../queries";

const TEXT_FIELDS: AuditField[] = ["reason", "request_reason", "note"];

/**
 * Readable details of one audit row: which row and "ชื่อช่อง: เดิม → ใหม่" for settings changes and student edits, the known
 * `data` keys for every other action (ids left out), and reasons on their own line.
 */
export async function AuditDetails({ row, names }: { row: AuditRow; names: AuditNames }) {
  const t = await getTranslations();
  const facts: AuditPart[] = [];
  const notes: AuditPart[] = [];

  const subject = subjectText(t, row.entity, row.subject);
  if (subject) facts.push({ label: null, text: subject });
  facts.push(...changeParts(t, row.entity, row.data, names));
  for (const key of AUDIT_FIELDS) {
    const text = factText(t, key, row.data?.[key], names);
    if (text === null) continue;
    (TEXT_FIELDS.includes(key) ? notes : facts).push({ label: key === "rows" ? null : t(`control.audit.fields.${key}`), text });
  }
  if (facts.length === 0 && notes.length === 0) return null;

  return (
    <div className="grid gap-0.5 text-meta">
      {facts.length > 0 ? (
        <p className="text-muted-foreground">
          {facts.map((f, i) => (
            // inline-block: a change stays on one line when it fits
            <span key={i}>
              <span className="inline-block">
                {f.label ? `${f.label}: ` : null}
                <span className="text-foreground">{f.text}</span>
                {i < facts.length - 1 ? " ·" : null}
              </span>{" "}
            </span>
          ))}
        </p>
      ) : null}
      {notes.map((n) => (
        <p key={n.label}>
          <span className="text-muted-foreground">{n.label}:</span> {n.text}
        </p>
      ))}
    </div>
  );
}
