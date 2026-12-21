"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircle, CalendarCheck, Check, Inbox, X } from "lucide-react";
import { toast } from "sonner";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryLink } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { packageLabel } from "@/lib/class-label";
import { cn, formatBaht, formatThaiDate, todayInBangkok } from "@/lib/utils";
import { reviewOrder } from "../actions";
import { joinRejectReason, splitRejectReason } from "../reject-reason";
import type { ReviewedToday, ReviewQueueOrder } from "../review-queries";
import { transferDateProblem } from "../transfer-date";
import { SlipImage } from "./slip-image";
import { TransferDateField } from "./transfer-date-field";
import { useErrorText } from "./use-error-text";

/**
 * Queue order plus what the server works out from `created_at`: two time labels (so server and client render the same
 * text) and `sentOn`, the Bangkok day the slip was sent.
 */
export type QueueOrder = ReviewQueueOrder & { when: string; sentAt: string; sentOn: string };

interface Confirmed {
  name: string;
  amount: number;
  docNo: string | null;
  documentId: string | null;
}

const BASE = "/staff/payments";
const REASONS = ["amount", "unclear", "target", "old", "other"] as const;
type Reason = (typeof REASONS)[number];

const orderName = (o: QueueOrder) => o.student?.name ?? o.parent ?? "—";

/**
 * D1 · ตรวจการชำระเงิน, the "รอตรวจ" tab: queue of slips (oldest first) on the left, the selected slip on the right
 * (`?order=<id>`). Confirm needs the 3-item checklist; reject opens the reason panel (D1b). After either, the next slip
 * opens and the confirmed note (D1c) stays above the queue; D1d when nothing is left.
 */
export function ReviewWorkspace({
  orders,
  selectedId,
  reviewed,
  schoolName,
}: {
  orders: QueueOrder[];
  selectedId: string | null;
  reviewed: ReviewedToday;
  schoolName: string;
}) {
  const t = useTranslations("cashier");
  const router = useRouter();
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const selected = orders.find((o) => o.id === selectedId) ?? orders[0] ?? null;

  /** Open the slip after `currentId` (or the one before it when it was the last). */
  function openNext(currentId: string) {
    const idx = orders.findIndex((o) => o.id === currentId);
    const next = orders[idx + 1] ?? orders[idx - 1] ?? null;
    router.replace(next && next.id !== currentId ? `${BASE}?order=${next.id}` : BASE, { scroll: false });
    router.refresh();
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[clamp(240px,34%,340px)_minmax(0,1fr)]">
      <section aria-label={t("queue.label")} className="grid gap-2.5">
        {confirmed ? (
          <ConfirmedNote confirmed={confirmed} onDismiss={() => setConfirmed(null)} />
        ) : orders.length > 0 ? (
          <p className="text-label font-semibold">{t("queue.progress", { done: reviewed.approved + reviewed.cancelled + reviewed.rejected, left: orders.length })}</p>
        ) : null}

        {orders.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border bg-card p-6 text-center">
            <Inbox className="size-7 text-muted-foreground" aria-hidden />
            <p className="text-label font-semibold">{t("queue.emptyTitle")}</p>
            <p className="text-meta text-muted-foreground">{t("queue.emptyHint")}</p>
          </div>
        ) : (
          <>
            <ul className="grid gap-2.5">
              {orders.map((o) => {
                const active = o.id === selected?.id;
                return (
                  <li key={o.id}>
                    <QueryLink
                      scope="order"
                      href={`${BASE}?order=${o.id}`}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "grid gap-1 rounded-lg bg-card transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
                        active ? "border-2 border-foreground p-[15px]" : "border p-4 hover:bg-muted",
                      )}
                    >
                      <span className="flex items-center gap-2 text-label font-semibold">
                        <span className="min-w-0 flex-1 truncate">{orderName(o)}</span>
                        <span className="shrink-0 tabular-nums">{formatBaht(o.total)}</span>
                      </span>
                      <span className="flex items-start gap-2 text-meta text-muted-foreground">
                        <span className="min-w-0 flex-1 truncate">
                          {[o.parent, o.method ? t(`methods.${o.method}`) : null].filter(Boolean).join(" · ")}
                        </span>
                        <span className="shrink-0 tabular-nums">{o.when}</span>
                      </span>
                    </QueryLink>
                  </li>
                );
              })}
            </ul>
            <p className="flex items-center gap-2 px-1 py-2 text-meta text-muted-foreground">
              <AlertCircle className="size-4 shrink-0" aria-hidden />
              {t("queue.order")}
            </p>
          </>
        )}
      </section>

      <PendingArea scope="order" fallback={<PageSkeleton kind="panel" />}>
        {selected ? (
          <OrderDetail
            key={selected.id}
            order={selected}
            schoolName={schoolName}
            onApproved={(c) => {
              setConfirmed(c);
              openNext(selected.id);
            }}
            onRejected={() => {
              setConfirmed(null);
              toast.success(t("rejectPanel.done"));
              openNext(selected.id);
            }}
          />
        ) : (
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-2.5 rounded-xl border bg-card p-7 text-center lg:min-h-[calc(100dvh-17rem)]">
            <CalendarCheck className="size-11 text-success-foreground" aria-hidden />
            <h2 className="font-heading text-title font-medium">{t("done.title")}</h2>
            <p className="text-label text-muted-foreground">
              {t("done.summary", {
                approved: reviewed.approved,
                amount: formatBaht(reviewed.approvedTotal),
                rejected: reviewed.rejected,
                cancelled: reviewed.cancelled,
              })}
            </p>
            <Button asChild variant="outline">
              <Link href={`${BASE}?tab=today`}>{t("done.openToday")}</Link>
            </Button>
          </div>
        )}
      </PendingArea>
    </div>
  );
}

function ConfirmedNote({ confirmed, onDismiss }: { confirmed: Confirmed; onDismiss: () => void }) {
  const t = useTranslations("cashier");
  return (
    <div role="status" className="relative grid gap-0.5 rounded-md border border-success-foreground bg-success p-3.5 pr-12">
      <p className="flex items-center gap-2 text-label font-semibold text-success-foreground">
        <Check className="size-[18px]" aria-hidden />
        {t("confirmed.title")}
      </p>
      <p className="text-meta">{t("confirmed.line", { name: confirmed.name, amount: formatBaht(confirmed.amount) })}</p>
      {confirmed.docNo ? <p className="text-meta">{t("confirmed.receipt", { docNo: confirmed.docNo })}</p> : null}
      {confirmed.documentId ? (
        <Link
          href={`/receipts/${confirmed.documentId}`}
          className="w-fit text-meta font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t("confirmed.open")}
        </Link>
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("confirmed.dismiss")}
        className="absolute top-1.5 right-1.5 flex size-10 items-center justify-center rounded-sm text-success-foreground hover:bg-card/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function Row({ label, children, strong = false }: { label: React.ReactNode; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-[7px] text-label">
      <span className={cn("min-w-0 flex-1", strong ? "font-semibold" : "text-muted-foreground")}>{label}</span>
      <span className="shrink-0 text-right font-medium tabular-nums">{children}</span>
    </div>
  );
}

/**
 * The card lays itself out by its own width (`@xl` = 576 px), because between lg and wide screens the sidebar and the
 * queue leave it narrower than it is on a tablet. Below `@xl`: slip above the details, buttons stacked, as on phones.
 * From `@xl`: side by side, where the details keep 252 px and the slip gives way (300 px from D1e at 1366 up).
 */
function OrderDetail({
  order,
  schoolName,
  onApproved,
  onRejected,
}: {
  order: QueueOrder;
  schoolName: string;
  onApproved: (c: Confirmed) => void;
  onRejected: () => void;
}) {
  const t = useTranslations("cashier");
  const tc = useTranslations();
  const errorText = useErrorText();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<"review" | "reject">("review");
  const [checks, setChecks] = useState([false, false, false]);
  const [reasons, setReasons] = useState<Reason[]>([]);
  const [detail, setDetail] = useState("");
  // Orders from before MVP2.2 have no transfer day: the database counts them on the day the slip was sent.
  const givenDate = order.transferredOn ?? order.sentOn;
  const [transferDate, setTransferDate] = useState(givenDate);
  const [showDateError, setShowDateError] = useState(false);
  const dateRef = useRef<HTMLButtonElement>(null);

  const amount = formatBaht(order.total);
  const name = orderName(order);
  const ready = checks.every(Boolean);
  const checklist = [t("checklist.amount", { amount }), t("checklist.target", { name: schoolName }), t("checklist.date")];

  const otherOn = reasons.includes("other");
  const reasonText = joinRejectReason(
    reasons.filter((r) => r !== "other").map((r) => t(`rejectPanel.reasons.${r}`)),
    detail,
  );
  const preview = splitRejectReason(reasonText);
  // An unchanged day is not checked or sent: the database keeps what it has.
  const dateChanged = transferDate !== givenDate;
  const dateProblem = dateChanged ? transferDateProblem(transferDate, todayInBangkok(), order.sentOn) : null;
  const canReject = reasonText !== "" && (!otherOn || detail.trim() !== "");

  function approve() {
    if (dateProblem) {
      setShowDateError(true);
      dateRef.current?.focus();
      return;
    }
    startTransition(async () => {
      const res = await reviewOrder({ order_id: order.id, approve: true, ...(dateChanged ? { transferred_on: transferDate } : {}) });
      if (!res.ok) {
        toast.error(res.code === "BAD_TRANSFER_DATE" ? t("detail.transferDateRefused") : errorText(res.code));
        return;
      }
      onApproved({ name, amount: order.total, docNo: res.data.doc_no ?? null, documentId: res.data.document_id ?? null });
    });
  }

  function reject() {
    startTransition(async () => {
      const res = await reviewOrder({ order_id: order.id, approve: false, reason: reasonText });
      if (!res.ok) {
        toast.error(errorText(res.code));
        return;
      }
      onRejected();
    });
  }

  const itemLabel = (i: QueueOrder["items"][number]) =>
    i.isPackage
      ? packageLabel(tc, { class_types: i.classTypes, sessions: i.sessions, days: i.days ?? 0 })
      : i.description;

  return (
    <article aria-label={name} className="@container flex min-w-0 flex-col rounded-xl border bg-card">
      <div className="grid gap-6 p-5 pb-0 sm:p-7 sm:pb-0">
        <header className="flex items-start gap-4">
          <div className="grid min-w-0 flex-1 gap-0.5">
            <h2 className="font-heading text-2xl font-medium">{name}</h2>
            <p className="text-meta text-muted-foreground">
              {order.parent ? t("detail.parentSent", { parent: order.parent, date: order.sentAt }) : t("detail.sent", { date: order.sentAt })}
            </p>
          </div>
          <StatusPill tone="warn">{t("detail.pending")}</StatusPill>
        </header>

        <div className="flex min-w-0 flex-col gap-8 @xl:flex-row @xl:items-start">
          <SlipImage url={order.slipUrl} className="@xl:w-[300px] @xl:min-w-0" />

          {mode === "review" ? (
            <div className="grid min-w-0 flex-1 content-start gap-4 @xl:min-w-63">
              <div className="grid">
                <p className="text-meta font-semibold text-muted-foreground">{t("detail.items")}</p>
                {order.items.map((i, idx) => (
                  <Row key={idx} label={itemLabel(i)}>
                    {formatBaht(i.amount)}
                  </Row>
                ))}
                {order.vat > 0 ? (
                  <>
                    <Row label={t("detail.net")}>{formatBaht(order.net)}</Row>
                    <Row label={order.vatRate > 0 ? t("detail.vat", { rate: order.vatRate }) : "VAT"}>{formatBaht(order.vat)}</Row>
                  </>
                ) : null}
                <div className="my-0.5 border-t" />
                <div className="flex flex-wrap items-start gap-x-3 py-[7px]">
                  <span className="text-label font-semibold">{t("detail.total")}</span>
                  <span className="ml-auto font-heading text-2xl font-medium tabular-nums">{t("detail.totalAmount", { amount })}</span>
                </div>
              </div>

              <TransferDateField
                ref={dateRef}
                id={`transfer-date-${order.id}`}
                label={t("detail.transferDate")}
                hint={order.transferredOn ? t("detail.transferDateHint") : t("detail.transferDateMissing")}
                error={
                  showDateError && dateProblem
                    ? t(`detail.transferDateErrors.${dateProblem}`, { date: formatThaiDate(order.sentOn) })
                    : undefined
                }
                lastDay={order.sentOn}
                value={transferDate}
                onValueChange={setTransferDate}
                onBlur={() => setShowDateError(true)}
              />

              <div className="grid gap-2 rounded-lg bg-muted p-4" role="group" aria-label={t("checklist.title", { done: checks.filter(Boolean).length, total: 3 })}>
                <p className="text-meta font-semibold text-muted-foreground">
                  {t("checklist.title", { done: checks.filter(Boolean).length, total: 3 })}
                </p>
                {checklist.map((label, i) => (
                  <button
                    key={i}
                    type="button"
                    role="checkbox"
                    aria-checked={checks[i]}
                    onClick={() => setChecks((c) => c.map((v, j) => (j === i ? !v : v)))}
                    className="flex min-h-7 items-center gap-2.5 rounded-sm text-left text-meta focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-[6px]",
                        checks[i] ? "bg-primary text-primary-foreground" : "border-2 border-subtle-foreground",
                      )}
                    >
                      {checks[i] ? <Check className="size-3.5" strokeWidth={3} /> : null}
                    </span>
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid">
                <div className="flex items-center gap-3 py-[7px] text-label">
                  <span className="min-w-0 flex-1 text-muted-foreground">{t("detail.method")}</span>
                  {order.method ? <StatusPill tone="neutral">{t(`methods.${order.method}`)}</StatusPill> : <span>—</span>}
                </div>
                {order.branch ? <Row label={t("detail.branch")}>{order.branch}</Row> : null}
                {order.student ? (
                  <Row label={t("detail.membership")}>
                    {order.student.membershipExpiresOn
                      ? t("detail.membershipUntil", { date: formatThaiDate(order.student.membershipExpiresOn) })
                      : t("detail.membershipNone")}
                  </Row>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="grid min-w-0 flex-1 content-start gap-3.5 @xl:min-w-63">
              <h3 className="font-heading text-xl font-medium">{t("rejectPanel.title")}</h3>
              <p className="text-meta text-muted-foreground">{t("rejectPanel.hint")}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t("rejectPanel.title")}>
                {REASONS.map((r) => (
                  <ChoiceChip
                    key={r}
                    selected={reasons.includes(r)}
                    onClick={() => setReasons((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]))}
                  >
                    {t(`rejectPanel.reasons.${r}`)}
                  </ChoiceChip>
                ))}
              </div>
              <Field
                label={otherOn ? t("rejectPanel.detailRequired") : t("rejectPanel.detail")}
                htmlFor={`reject-detail-${order.id}`}
              >
                <Input
                  id={`reject-detail-${order.id}`}
                  value={detail}
                  maxLength={400}
                  onChange={(e) => setDetail(e.target.value)}
                  placeholder={t("rejectPanel.detailPlaceholder")}
                />
              </Field>
              <div className="grid gap-1 rounded-md bg-muted p-3.5" aria-live="polite">
                <p className="text-meta font-semibold text-muted-foreground">{t("rejectPanel.previewTitle")}</p>
                <p className="text-label">{reasonText ? t("rejectPanel.preview", { reason: preview.title }) : t("rejectPanel.previewEmpty")}</p>
                {preview.detail ? <p className="text-meta">{preview.detail}</p> : null}
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="z-10 mt-6 rounded-b-xl bg-card px-5 pb-5 sm:px-7 sm:pb-7 lg:@xl:sticky lg:@xl:bottom-0">
        <div className="flex flex-col gap-3 border-t pt-6 @xl:flex-row @xl:items-center">
          {mode === "review" ? (
            <>
              <p className="min-w-0 flex-1 text-meta text-muted-foreground">{ready ? t("checklist.ready") : t("checklist.hint")}</p>
              <Button variant="danger" size="lg" disabled={pending} onClick={() => setMode("reject")}>
                {t("reject")}
              </Button>
              <Button size="lg" disabled={pending || !ready} onClick={approve}>
                {t("approve", { amount })}
              </Button>
            </>
          ) : (
            <>
              <p className="min-w-0 flex-1 text-meta text-muted-foreground">{t("rejectPanel.footer")}</p>
              <Button variant="secondary" size="lg" disabled={pending} onClick={() => setMode("review")}>
                {t("rejectPanel.cancel")}
              </Button>
              <Button variant="danger" size="lg" disabled={pending || !canReject} onClick={reject}>
                {t("rejectPanel.confirm")}
              </Button>
            </>
          )}
        </div>
      </footer>
    </article>
  );
}
