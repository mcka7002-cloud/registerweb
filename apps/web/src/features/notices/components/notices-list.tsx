import { getTranslations } from "next-intl/server";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";
import type { NoticeStatus, StaffNotice } from "../shared";
import { EditNoticeDialog } from "./edit-notice-dialog";
import { NoticeHistoryDialog } from "./notice-history-dialog";
import { TakeDownButton } from "./take-down-button";

/** Desktop columns of D12; below xl each notice stacks into a card with inline labels. */
const COLS =
  "xl:grid xl:grid-cols-[minmax(0,2fr)_110px_120px_minmax(150px,0.8fr)_minmax(150px,0.8fr)_150px] xl:items-center xl:gap-4";
const TONE: Record<NoticeStatus, StatusTone> = { live: "ok", ended: "neutral", down: "neutral" };
const head = "text-meta font-semibold text-muted-foreground";

const dayOf = (timestamp: string) => formatThaiDate(todayInBangkok(new Date(timestamp)));

/**
 * D12 table: ข้อความ, สาขา, แสดงถึง, สถานะ (with who took it down, and how often it was edited with its history), ผู้ลง,
 * and "แก้ไข" / "เอาลง" where `can_edit` / `can_take_down`.
 */
export async function NoticesList({ notices, today }: { notices: StaffNotice[]; today: string }) {
  const t = await getTranslations("notices");

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div aria-hidden className={cn("hidden bg-muted px-5 py-2.5", COLS)}>
        <span className={head}>{t("columns.body")}</span>
        <span className={head}>{t("columns.branch")}</span>
        <span className={head}>{t("columns.showUntil")}</span>
        <span className={head}>{t("columns.status")}</span>
        <span className={head}>{t("columns.postedBy")}</span>
        <span />
      </div>
      <ul>
        {notices.map((n) => {
          const branch = n.branchName ?? t("allBranches");
          const until = formatThaiDate(n.showUntil);
          const posted = dayOf(n.createdAt);
          const from = n.branchName ? t("parent.fromBranch", { branch: n.branchName }) : t("parent.fromSchool");
          const edited =
            n.editCount > 0 && n.updatedAt
              ? n.updatedByName
                ? t("editedBy", { count: n.editCount, name: n.updatedByName, date: dayOf(n.updatedAt) })
                : t("edited", { count: n.editCount, date: dayOf(n.updatedAt) })
              : null;
          const down =
            n.status === "down" && n.takenDownAt
              ? [n.takenDownByName ? t("takenDownBy", { name: n.takenDownByName }) : null, t("takenDownOn", { date: dayOf(n.takenDownAt) })]
              : null;

          return (
            <li key={n.id} className={cn("grid gap-2 border-t px-5 py-4 first:border-t-0 xl:first:border-t", COLS)}>
              <div className="grid min-w-0 justify-items-start gap-1">
                {n.important ? <StatusPill tone="warn">{t("important")}</StatusPill> : null}
                <p className={cn("text-label break-words whitespace-pre-line", n.status !== "live" && "text-muted-foreground")}>{n.body}</p>
              </div>

              <span className="hidden text-label font-medium xl:block">{branch}</span>
              <span className="hidden text-label font-medium tabular-nums xl:block">{until}</span>

              <div className="grid justify-items-start gap-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StatusPill tone={TONE[n.status]}>{t(`status.${n.status}`)}</StatusPill>
                  <span className="text-meta text-muted-foreground xl:hidden">
                    {branch} · {t("showUntilLine", { date: until })}
                  </span>
                </div>
                {down ? (
                  <span className="grid text-help text-muted-foreground">
                    {down.filter(Boolean).map((line) => (
                      <span key={line}>{line}</span>
                    ))}
                  </span>
                ) : null}
                {edited ? <span className="text-help text-muted-foreground">{edited}</span> : null}
                {n.edits.length > 0 ? <NoticeHistoryDialog edits={n.edits} /> : null}
              </div>

              <div className="grid gap-0.5">
                <span className="hidden text-label font-medium xl:block">{n.createdByName ?? "—"}</span>
                <span className="hidden text-meta text-muted-foreground tabular-nums xl:block">{posted}</span>
                <span className="text-meta text-muted-foreground xl:hidden">
                  {n.createdByName ? t("postedByLine", { name: n.createdByName, date: posted }) : t("postedOnLine", { date: posted })}
                </span>
              </div>

              <div className={cn("flex flex-wrap gap-x-2 xl:justify-end", !n.canEdit && !n.canTakeDown && "max-xl:hidden")}>
                {n.canEdit ? (
                  <EditNoticeDialog
                    noticeId={n.id}
                    body={n.body}
                    showUntil={n.showUntil}
                    important={n.important}
                    from={from}
                    postedOn={posted}
                    today={today}
                  />
                ) : null}
                {n.canTakeDown ? <TakeDownButton noticeId={n.id} body={n.body} /> : null}
                {!n.canEdit && !n.canTakeDown ? (
                  <span aria-hidden className="hidden text-label text-muted-foreground xl:block">
                    —
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
