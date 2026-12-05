import { CLASS_TYPES, type ClassType } from "@registerweb/domain";
import { classTypesText } from "@/lib/class-label";
import { formatBaht, formatThaiDate } from "@/lib/utils";
import { AUDIT_ACTIONS, AUDIT_COLUMNS, AUDIT_TABLES, TECHNICAL_COLUMNS, type AuditField, type ValueKind } from "./audit";
import { auditChanges } from "./audit-changes";
import { formatThaiDateTime } from "./format";

/** The root translator (`getTranslations()`): the texts below come from `control`, `admin` and `roles`. */
export type Translate = (key: string, values?: Record<string, string | number>) => string;
/** Thai names by branch id and profile id. */
export type AuditNames = ReadonlyMap<string, string>;
/** One "ชื่อช่อง: ค่า" of the details column; without a label the text stands alone. */
export interface AuditPart {
  label: string | null;
  text: string;
}

const A = "control.audit";
const SETTING_ACTION = /^(create|update|delete)_setting$/;
const VALUE_KEYS = ["cash", "transfer", "promptpay", "slip", "scan", "manual", "online", "offline_sync"];
const PRICE_KEYS = ["membership_new", "membership_renewal", "exam_color", "exam_black", "exam_photo", "card_replacement"];
const EMPTY_HAS_MEANING: (ValueKind | undefined)[] = ["limit", "scope"];

const columnsOf = (entity: string): Record<string, ValueKind> => (AUDIT_COLUMNS as Record<string, Record<string, ValueKind>>)[entity] ?? {};

/**
 * "แก้ไขแพ็กเกจ" for a direct write, "ถอนคำขอ…" when whoever asked to void a receipt took it back, the action's own label
 * otherwise; never the stored English name.
 */
export function actionText(
  t: Translate,
  { action, entity, actor_id, data }: { action: string; entity: string; actor_id: string | null; data: Record<string, unknown> | null },
): string {
  if (action === "reject_void" && actor_id !== null && data?.requested_by === actor_id) return t(`${A}.withdrawVoid`);
  const verb = SETTING_ACTION.exec(action)?.[1];
  if (verb && (AUDIT_TABLES as readonly string[]).includes(entity)) return t(`${A}.settingActions.${verb}`, { table: t(`${A}.tables.${entity}`) });
  return (AUDIT_ACTIONS as readonly string[]).includes(action) ? t(`${A}.actions.${action}`) : t(`${A}.otherAction`);
}

function valueText(t: Translate, kind: ValueKind, v: unknown, names: AuditNames): string {
  if (v === null || v === undefined || v === "") {
    return t(kind === "limit" ? `${A}.values.unlimited` : kind === "scope" ? `${A}.allBranches` : `${A}.values.none`);
  }
  switch (kind) {
    case "money":
      return formatBaht(Number(v));
    case "percent":
      return `${Number(v)}%`;
    case "yesNo":
      return t(v === true ? `${A}.values.yes` : `${A}.values.no`);
    case "time":
      return t(`${A}.values.time`, { time: String(v).slice(0, 5) });
    case "weekday":
      return t(`admin.schedule.days.${Number(v)}`);
    case "role":
      return t(`roles.${String(v)}`);
    case "branch":
    case "scope":
      return names.get(String(v)) ?? t(`${A}.unknownBranch`);
    case "person":
      return names.get(String(v)) ?? t(`${A}.unknownUser`);
    case "price":
      return t(PRICE_KEYS.includes(String(v)) ? `${A}.values.${String(v)}` : `${A}.values.otherPrice`);
    case "classType":
    case "classTypes": {
      const types = (Array.isArray(v) ? v : [v]).filter((x): x is ClassType => (CLASS_TYPES as readonly unknown[]).includes(x));
      return classTypesText(t, types);
    }
    case "language":
      return t(v === "th" ? `${A}.values.thai` : `${A}.values.english`);
    default:
      return String(v);
  }
}

/**
 * What a settings change or a student edit changed, as "ชื่อช่อง: เดิม → ใหม่". A hidden column reads "แก้ไข<ชื่อช่อง>", an added or
 * deleted row lists its values, and columns without a Thai label are only counted. Empty for rows written before MVP2.2.
 */
export function changeParts(t: Translate, entity: string, data: Record<string, unknown> | null, names: AuditNames): AuditPart[] {
  const columns = columnsOf(entity);
  const isUpdate = !!data && "changes" in data;
  const changes = auditChanges(data).filter(
    (c) =>
      !(TECHNICAL_COLUMNS as readonly string[]).includes(c.field) &&
      (isUpdate || c.from !== null || c.to !== null || EMPTY_HAS_MEANING.includes(columns[c.field])),
  );

  const parts = Object.entries(columns).flatMap(([field, kind]): AuditPart[] => {
    const c = changes.find((x) => x.field === field);
    if (!c) return [];
    const label = t(`${A}.columns.${entity}.${field}`);
    if (c.hidden || kind === "private") return isUpdate ? [{ label: null, text: t(`${A}.hiddenChange`, { field: label }) }] : [];
    const last = valueText(t, kind, isUpdate ? c.to : (c.to ?? c.from), names);
    const end = kind === "money" ? t(`${A}.values.baht`, { amount: last }) : last;
    return [{ label, text: isUpdate ? t(`${A}.change`, { from: valueText(t, kind, c.from, names), to: end }) : end }];
  });

  const others = changes.filter((c) => !Object.hasOwn(columns, c.field)).length;
  if (others > 0) parts.push({ label: null, text: t(parts.length > 0 ? `${A}.moreColumns` : `${A}.columnCount`, { count: others }) });
  return parts;
}

/** Which row an update changed ("ครูเอ ทดสอบ", "จันทร์ 17:00 น."), from the few columns `listAuditLogs` reads for it. */
export function subjectText(t: Translate, entity: string, subject: Record<string, unknown> | null): string | null {
  if (!subject) return null;
  const columns = columnsOf(entity);
  return Object.entries(subject)
    .map(([field, v]) => valueText(t, columns[field] ?? "text", v, new Map()))
    .join(" ");
}

const dayText = (t: Translate, v: unknown) => (typeof v === "string" && v ? formatThaiDate(v.slice(0, 10)) : t(`${A}.values.none`));

/** One known `data` key of the other actions (receipts, check-ins, consents, downloads); null = nothing to show. */
export function factText(t: Translate, key: AuditField, v: unknown, names: AuditNames = new Map()): string | null {
  if (v === null || v === undefined || v === "") return null;
  switch (key) {
    case "total":
      return t(`${A}.values.baht`, { amount: formatBaht(Number(v)) });
    case "attended":
    case "whole_schedule":
    case "with_membership":
    case "wrong_person":
      return t(v === true ? `${A}.values.yes` : `${A}.values.no`);
    case "method":
    case "source":
      return VALUE_KEYS.includes(String(v)) ? t(`${A}.values.${String(v)}`) : String(v);
    case "trial_at":
      return formatThaiDateTime(String(v));
    case "teachers":
    case "packages":
      return Array.isArray(v) ? t(`${A}.values.count`, { count: v.length }) : null;
    case "paid_on":
    case "package_expires_on":
    case "membership_expires_on":
      return dayText(t, v);
    case "from_branch":
    case "to_branch":
      return names.get(String(v)) ?? t(`${A}.unknownBranch`);
    case "transferred_on":
      return Array.isArray(v) ? t(`${A}.change`, { from: dayText(t, v[0]), to: dayText(t, v[1]) }) : dayText(t, v);
    case "kind":
      return t(v === "health" ? `${A}.values.health` : `${A}.values.publish`);
    case "granted":
      return t(v === true ? `${A}.values.granted` : `${A}.values.withdrawn`);
    case "by":
      return t(v === "parent" ? "roles.customer" : `${A}.values.staff`);
    case "month":
      return formatThaiDate(`${String(v)}-01`, { month: "short", year: "numeric" });
    case "rows":
      return t(`${A}.values.receipts`, { count: Number(v) });
    default:
      return typeof v === "object" ? null : String(v);
  }
}
