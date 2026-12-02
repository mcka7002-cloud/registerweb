"use client";

import { useEffect, useRef, useState } from "react";
import { Check, History, Loader, ScanLine, WifiOff, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { BeltIcon } from "@/features/belts/belt";
import { cn } from "@/lib/utils";
import type { SeeTeacherReason } from "../kiosk";

export type Outcome =
  | { kind: "checking" }
  | { kind: "slow" }
  | { kind: "ok"; name: string | null; beltRankId: number | null }
  | { kind: "seeTeacher"; name: string | null; beltRankId: number | null; reason: SeeTeacherReason | null }
  | { kind: "unreadable" }
  | { kind: "already"; name: string | null; beltRankId: number | null; at: string | null }
  | { kind: "offline" };

/** Full-screen colours and icon per result (Figma K2, K3, K3b–K3f). */
const LOOK: Record<
  Outcome["kind"],
  { screen: string; ring: string; icon: LucideIcon; iconClass: string; iconSize: number; stroke: number; bar?: string }
> = {
  ok: { screen: "bg-success", ring: "bg-success-foreground", icon: Check, iconClass: "text-primary-foreground", iconSize: 84, stroke: 2.5, bar: "bg-success-foreground" },
  seeTeacher: { screen: "bg-primary-soft", ring: "bg-primary", icon: X, iconClass: "text-primary-foreground", iconSize: 84, stroke: 2.5, bar: "bg-primary" },
  unreadable: { screen: "bg-warning", ring: "bg-warning-foreground", icon: ScanLine, iconClass: "text-primary-foreground", iconSize: 72, stroke: 2.5, bar: "bg-warning-foreground" },
  already: { screen: "bg-gold-soft", ring: "bg-gold", icon: History, iconClass: "text-gold-foreground", iconSize: 72, stroke: 2.6, bar: "bg-gold-foreground" },
  offline: { screen: "bg-muted", ring: "bg-muted-foreground", icon: WifiOff, iconClass: "text-primary-foreground", iconSize: 72, stroke: 2.5 },
  checking: { screen: "bg-background", ring: "border-[6px] border-gold bg-card", icon: Loader, iconClass: "text-gold-foreground motion-safe:animate-spin", iconSize: 72, stroke: 3 },
  slow: { screen: "bg-background", ring: "border-[6px] border-gold bg-card", icon: Loader, iconClass: "text-gold-foreground motion-safe:animate-spin", iconSize: 72, stroke: 3 },
};

/**
 * One kiosk result, readable from a distance. Tapping anywhere closes it (not while checking); `closeMs` draws the
 * countdown bar of the auto-close that the scanner runs. Remount (key) per result so the bar starts again.
 */
export function ResultScreen({
  outcome,
  classLine,
  online,
  closeMs,
  slowMs,
  timeoutMs,
  onClose,
}: {
  outcome: Outcome;
  /** "คลาส 17:00–18:00 น. · สาขาหลัก" on the success screen. */
  classLine: string;
  online: boolean;
  /** Auto-close time; none = stays until tapped or the next scan (K3d). */
  closeMs?: number;
  /** K3f: time left until the check gives up and shows "เชื่อมต่อไม่ได้". */
  slowMs: number;
  /** When a check gives up, counted from the scan. */
  timeoutMs: number;
  onClose: () => void;
}) {
  const t = useTranslations("checkin.result");
  const tOffline = useTranslations("checkin.offline");
  const look = LOOK[outcome.kind];
  const Icon = look.icon;
  const pending = outcome.kind === "checking" || outcome.kind === "slow";
  const name = "name" in outcome ? outcome.name : null;
  const beltRankId = "beltRankId" in outcome ? outcome.beltRankId : null;

  const title = {
    ok: t("ok"),
    seeTeacher: t("failed"),
    unreadable: t("unreadable"),
    already: t("already"),
    offline: t("offline"),
    checking: t("checking"),
    slow: t("slow"),
  }[outcome.kind];

  const reason =
    outcome.kind === "seeTeacher"
      ? [t("seeTeacher"), t("seeTeacherHint")]
      : outcome.kind === "unreadable"
        ? [t("scanAgain"), t("scanAgainHint")]
        : outcome.kind === "already"
          ? [t("goIn"), outcome.at ? t("alreadyAt", { time: outcome.at }) : t("alreadyNoTime")]
          : outcome.kind === "offline"
            ? [t("seeTeacher"), t("offlineHint")]
            : null;
  const why = outcome.kind === "seeTeacher" && outcome.reason ? t(`reasons.${outcome.reason}`) : null;

  return (
    <div
      role="status"
      aria-live="assertive"
      onClick={pending ? undefined : onClose}
      className={cn("fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 overflow-y-auto p-12 text-center", look.screen)}
    >
      {outcome.kind === "offline" && !online ? (
        <p className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-body font-semibold text-warning-foreground">
          <WifiOff size={18} className="text-gold-foreground" strokeWidth={2} absoluteStrokeWidth aria-hidden />
          {tOffline("badge")}
        </p>
      ) : null}

      <div className={cn("flex size-[168px] shrink-0 items-center justify-center rounded-full", look.ring)}>
        <Icon
          className={look.iconClass}
          size={look.iconSize}
          strokeWidth={look.stroke}
          absoluteStrokeWidth
          aria-hidden
        />
      </div>

      <p className="font-heading text-display leading-[1.35] text-foreground">{title}</p>

      {name ? (
        <div className="flex max-w-full items-center gap-5">
          {beltRankId !== null ? <BeltIcon rankId={beltRankId} className="h-10 w-16" /> : null}
          <p className="min-w-0 font-heading text-[88px] leading-[1.15] break-words text-foreground">{name}</p>
        </div>
      ) : null}

      {outcome.kind === "ok" ? <p className="text-xl text-muted-foreground">{classLine}</p> : null}

      {reason ? (
        <div className="flex flex-col items-center gap-1 px-8 py-5">
          <p className="font-heading text-[44px] leading-[1.35] text-foreground">{reason[0]}</p>
          {why ? <p className="text-[22px] leading-[1.5] font-semibold text-foreground">{why}</p> : null}
          <p className="text-[22px] leading-[1.5] text-muted-foreground">{reason[1]}</p>
        </div>
      ) : null}

      {outcome.kind === "slow" ? (
        <>
          <p className="text-[22px] text-muted-foreground">{t("slowHint")}</p>
          <Bar ms={slowMs} barClass="bg-gold-foreground" centered />
          <p className="text-lg text-muted-foreground">{t("slowLimit", { seconds: Math.round(timeoutMs / 1000) })}</p>
        </>
      ) : null}

      {outcome.kind === "ok" && closeMs ? (
        <div className="flex flex-col items-center gap-2.5">
          <Bar ms={closeMs} barClass={look.bar!} />
          <Seconds ms={closeMs} render={(s) => t("returnIn", { seconds: s })} />
        </div>
      ) : null}

      {reason ? (
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="min-h-[60px] rounded-2xl border-2 border-border bg-card px-14 py-4 text-2xl font-semibold text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            {t("close")}
          </button>
          {closeMs && look.bar ? (
            <>
              <Bar ms={closeMs} barClass={look.bar} />
              <Seconds ms={closeMs} render={(s) => t("closeIn", { seconds: s })} />
            </>
          ) : (
            <p className="text-lg text-muted-foreground">{t("closeOrScan")}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Countdown track (400 × 16): the bar fills over `ms`; `centered` grows it from the middle (K3f). */
function Bar({ ms, barClass, centered = false }: { ms: number; barClass: string; centered?: boolean }) {
  const fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = fill.current;
    if (!el) return;
    // Lay out the empty bar first (reading offsetWidth forces it), then let the width transition run.
    void el.offsetWidth;
    el.style.width = "100%";
  }, []);
  return (
    <div
      aria-hidden
      className={cn("flex h-4 w-[400px] max-w-full overflow-hidden rounded-lg border border-border bg-card", centered && "justify-center")}
    >
      <div
        ref={fill}
        className={cn("h-full w-0 shrink-0 rounded-lg transition-[width] ease-linear", barClass)}
        style={{ transitionDuration: `${ms}ms` }}
      />
    </div>
  );
}

/** "… ใน 3 วินาที" counting down once a second. */
function Seconds({ ms, render }: { ms: number; render: (seconds: number) => string }) {
  const [left, setLeft] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setLeft(Math.max(1, Math.ceil((ms - (Date.now() - start)) / 1000))), 200);
    return () => clearInterval(id);
  }, [ms]);
  return <p className="text-lg text-muted-foreground">{render(left)}</p>;
}
