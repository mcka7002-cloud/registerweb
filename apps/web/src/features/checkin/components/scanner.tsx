"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ScanLine, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RpcResult } from "@/lib/rpc";
import { cn } from "@/lib/utils";
import { checkIn } from "../actions";
import {
  bangkokHhmm,
  displayName,
  keypadAppend,
  keypadComplete,
  keypadDelete,
  needsReload,
  resultKind,
  seeTeacherReason,
  type CheckinResult,
} from "../kiosk";
import type { SessionBoard } from "../queries";
import { useKioskClaim } from "../use-kiosk-claim";
import { ClaimPanel } from "./claim-panel";
import { ClassPanel, type RecentCheckin } from "./class-panel";
import { Keypad } from "./keypad";
import { ResultScreen, type Outcome } from "./result-screen";

/** K2 closes after 3 s, K3/K3b/K3c after 5 s (Figma countdown text). K3d stays until tapped or the next scan. */
const OK_MS = 3000;
const PROBLEM_MS = 5000;
/** K3e shows only when a check takes longer than this, so a fast answer does not flash it. */
const CHECKING_DELAY_MS = 300;
/** K3f "รอแป๊บนะ…" from 3 s; at 10 s the scan gives up with K3d "เชื่อมต่อไม่ได้". */
const SLOW_MS = 3000;
const TIMEOUT_MS = 10_000;
/** K1c: a class picked by a teacher goes back to the current class after 15 minutes. */
const OTHER_CLASS_MS = 15 * 60_000;
/** Reload counts, latest check-ins and the current class while idle. */
const REFRESH_MS = 60_000;

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** navigator.onLine, true on the server. */
function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

interface Shown {
  id: number;
  outcome: Outcome;
  closeMs?: number;
}

/**
 * The kiosk (Figma K1, K1b, K1c, K7 and the result screens K2–K3f).
 * A Bluetooth scanner types the code like a keyboard and presses Enter. The code field keeps focus, and a
 * window key listener catches keys when focus is elsewhere (after a tap on a result), so no tap is needed first.
 */
export function Scanner({
  branchId,
  branchName,
  sessionId,
  timeLabel,
  currentTimeLabel,
  isOtherClass,
  dateLabel,
  board,
  currentHref,
  footer,
}: {
  branchId: string;
  branchName: string;
  sessionId: string;
  /** "17:00–18:00 น." of the class being checked into. */
  timeLabel: string;
  /** "17:00" of the current class, for the K1c bar. */
  currentTimeLabel: string | null;
  /** K1c: the class being checked into is not the current one. */
  isOtherClass: boolean;
  dateLabel: string;
  /** Null when the role cannot read the class roster (kiosk). */
  board: SessionBoard | null;
  /** The kiosk on the current class (K1c returns here). */
  currentHref: string;
  /** Secondary actions: change class or branch, sign out. */
  footer: React.ReactNode;
}) {
  const t = useTranslations("checkin");
  const router = useRouter();
  const online = useOnline();
  /** K7: a teacher opened a QR for a parent. It takes the scan area; the result screens lie over it. */
  const { claim, close: closeClaim } = useKioskClaim(branchId);
  const showKeypad = online && !claim;

  const inputRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef("");
  /** The code in the field was tapped on the keypad, so its zeros are filled in on submit. Never true for a scan. */
  const tappedRef = useRef(false);
  const [code, setCodeState] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<Shown | null>(null);
  const [localRecent, setLocalRecent] = useState<RecentCheckin[]>([]);

  const seq = useRef(0);
  const pendingRef = useRef<number | null>(null);
  /** The request that timed out and the K3d it showed: a late answer may still replace that screen. */
  const lateRef = useRef<{ request: number; shown: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waitTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const boardRef = useRef(board);
  boardRef.current = board;

  const setCode = useCallback((next: string, tapped = false) => {
    codeRef.current = next;
    tappedRef.current = tapped;
    setCodeState(next);
  }, []);

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }, []);

  const clearWaitTimers = useCallback(() => {
    waitTimers.current.forEach(clearTimeout);
    waitTimers.current = [];
  }, []);

  const show = useCallback(
    (outcome: Outcome, closeMs?: number): number => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      const next: Shown = { id: ++seq.current, outcome, closeMs };
      shownRef.current = next;
      setShown(next);
      if (closeMs) {
        closeTimer.current = setTimeout(() => {
          if (shownRef.current?.id === next.id) {
            shownRef.current = null;
            setShown(null);
          }
        }, closeMs);
      }
      focusInput();
      return next.id;
    },
    [focusInput],
  );

  const dismiss = useCallback(() => {
    if (pendingRef.current !== null) return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    shownRef.current = null;
    setShown(null);
    focusInput();
  }, [focusInput]);

  const showResult = useCallback(
    (res: RpcResult<CheckinResult>, barcode: string) => {
      const data = res.ok ? res.data : null;
      const student = boardRef.current?.roster[barcode];
      const name = displayName(data) ?? student?.name ?? null;
      const beltRankId = student?.beltRankId ?? null;
      switch (resultKind(res)) {
        case "ok":
          if (!boardRef.current && name) {
            const id = data?.attendance_id ?? `${Date.now()}`;
            setLocalRecent((list) => [{ id, name, beltRankId, at: bangkokHhmm(new Date()) }, ...list].slice(0, 3));
          }
          show({ kind: "ok", name, beltRankId }, OK_MS);
          router.refresh();
          break;
        case "already":
          show({ kind: "already", name, beltRankId, at: student?.checkedInAt ?? null }, PROBLEM_MS);
          break;
        case "unreadable":
          show({ kind: "unreadable" }, PROBLEM_MS);
          break;
        case "seeTeacher":
          show({ kind: "seeTeacher", name, beltRankId, reason: seeTeacherReason(res) }, PROBLEM_MS);
          break;
        case "offline":
          show({ kind: "offline" });
          break;
      }
      if (needsReload(res)) router.refresh();
    },
    [router, show],
  );

  const submit = useCallback(
    async (raw: string) => {
      const barcode = tappedRef.current ? keypadComplete(raw.trim()) : raw.trim();
      setCode("");
      if (barcode === "" || pendingRef.current !== null) return;
      if (!navigator.onLine) {
        show({ kind: "offline" });
        return;
      }

      const request = ++seq.current;
      pendingRef.current = request;
      lateRef.current = null;
      clearWaitTimers();
      if (closeTimer.current) clearTimeout(closeTimer.current);
      // A result still on screen belongs to the previous child: replace it at once.
      if (shownRef.current) show({ kind: "checking" });
      else waitTimers.current.push(setTimeout(() => show({ kind: "checking" }), CHECKING_DELAY_MS));
      waitTimers.current.push(setTimeout(() => show({ kind: "slow" }), SLOW_MS));
      waitTimers.current.push(
        setTimeout(() => {
          if (pendingRef.current !== request) return;
          pendingRef.current = null;
          lateRef.current = { request, shown: show({ kind: "offline" }) };
        }, TIMEOUT_MS),
      );

      let res: RpcResult<CheckinResult> | null = null;
      try {
        res = await checkIn({
          clientUuid: crypto.randomUUID(),
          branchId,
          sessionId,
          barcode,
          scannedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error("[kiosk] check-in failed", err);
      }

      if (pendingRef.current !== request) {
        // Answer after the 10 s give-up: show it only if its "เชื่อมต่อไม่ได้" is still on screen.
        // (Set by the timeout callback; TypeScript still sees the `null` assigned above.)
        const late = lateRef.current as { request: number; shown: number } | null;
        if (res && late?.request === request && shownRef.current?.id === late.shown) showResult(res, barcode);
        router.refresh();
        return;
      }
      pendingRef.current = null;
      clearWaitTimers();
      if (res) showResult(res, barcode);
      else show({ kind: "offline" });
    },
    [branchId, clearWaitTimers, router, sessionId, setCode, show, showResult],
  );

  // Keys typed while the code field does not have focus (e.g. after a tap on a result screen).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.target === inputRef.current || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (e.key === "Escape") {
        dismiss();
        return;
      }
      if (e.key === "Enter") {
        if (codeRef.current.trim() === "") return;
        e.preventDefault();
        void submit(codeRef.current);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setCode(codeRef.current.slice(0, -1));
      } else if (e.key.length === 1 && e.key !== " ") {
        e.preventDefault();
        setCode(codeRef.current + e.key);
      } else {
        return;
      }
      focusInput();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dismiss, focusInput, setCode, submit]);

  useEffect(() => {
    // Focus without scrolling (autoFocus would scroll a phone screen down to the field).
    inputRef.current?.focus({ preventScroll: true });
    const timers = waitTimers.current;
    return () => {
      timers.forEach(clearTimeout);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, [focusInput]);

  // Keep the panel and the current class up to date while nobody is scanning.
  useEffect(() => {
    const id = setInterval(() => {
      if (pendingRef.current === null && !shownRef.current && navigator.onLine) router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [router]);

  // Back online: the banner goes away on its own (K1b); reload what was missed.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) router.refresh();
    wasOnline.current = online;
  }, [online, router]);

  const recent: RecentCheckin[] = board ? board.recent : localRecent;

  return (
    <div className="flex min-h-dvh flex-col bg-background md:h-dvh md:flex-row">
      <ClassPanel
        dateLabel={dateLabel}
        timeLabel={timeLabel}
        branchName={branchName}
        teachers={board?.teachers ?? null}
        counts={board ? { attended: board.attended, booked: board.booked } : null}
        recent={recent}
        other={isOtherClass}
        otherBar={
          isOtherClass ? (
            <OtherClassBar
              chosenTime={timeLabel.slice(0, 5)}
              currentTime={currentTimeLabel}
              onExpire={() => {
                if (pendingRef.current === null) router.replace(currentHref);
              }}
            />
          ) : null
        }
        footer={footer}
      />

      <main
        className={cn("flex min-w-0 flex-1 flex-col gap-7 px-8 py-10 lg:px-14 lg:py-12", !online && !claim && "justify-center")}
      >
        {!online ? (
          <div className="flex w-full items-center gap-4 rounded-2xl border-[1.5px] border-warning-foreground bg-warning px-6 py-4">
            <WifiOff size={36} className="shrink-0 text-warning-foreground" strokeWidth={1.25} absoluteStrokeWidth aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-[22px] font-semibold text-foreground">{t("offline.title")}</p>
              <p className="text-[17px] text-muted-foreground">{t("offline.body")}</p>
            </div>
          </div>
        ) : null}

        {claim ? (
          <ClaimPanel claim={claim} onClose={closeClaim} />
        ) : (
          <section className="flex w-full flex-col items-center gap-2.5 rounded-3xl border-4 border-gold bg-card px-8 py-7 text-center">
            <ScanLine size={88} className="text-gold-foreground" strokeWidth={1.5} absoluteStrokeWidth aria-hidden />
            <h2 className="text-[32px] leading-[1.35] text-foreground lg:text-display lg:leading-[1.35]">{t("scan.title")}</h2>
            <p className="text-xl text-muted-foreground">{t("scan.hint")}</p>
          </section>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(codeRef.current);
          }}
          // Offline (K1b) and beside a QR (K7) there is no keypad, but the field stays: a scan still reaches it.
          className={showKeypad ? "flex w-full flex-col gap-7" : "sr-only"}
        >
          <label htmlFor="kiosk-code" className={showKeypad ? "text-xl font-semibold text-muted-foreground" : undefined}>
            {t("scan.forgot")}
          </label>
          <input
            id="kiosk-code"
            ref={inputRef}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onBlur={focusInput}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="none"
            enterKeyHint="go"
            placeholder={t("scan.placeholder")}
            className={
              showKeypad
                ? "h-[88px] w-full min-w-0 rounded-[20px] bg-card px-7 text-[26px] leading-[1.35] tracking-wide text-foreground caret-primary outline-none placeholder:text-muted-foreground"
                : "w-px"
            }
          />
          {showKeypad ? (
            <Keypad
              // Tapped only if the whole code was: digits added to a typed or scanned code leave it as it is.
              onDigit={(d) => setCode(keypadAppend(codeRef.current, d), codeRef.current === "" || tappedRef.current)}
              onDelete={() => setCode(keypadDelete(codeRef.current), tappedRef.current)}
            />
          ) : null}
        </form>
      </main>

      {shown ? (
        <ResultScreen
          key={shown.id}
          outcome={shown.outcome}
          closeMs={shown.closeMs}
          slowMs={TIMEOUT_MS - SLOW_MS}
          timeoutMs={TIMEOUT_MS}
          online={online}
          classLine={t("result.classLine", { time: timeLabel, branch: branchName })}
          onClose={dismiss}
        />
      ) : null}
    </div>
  );
}

/** K1c "Other class bar": counts down to the return to the current class. */
function OtherClassBar({
  chosenTime,
  currentTime,
  onExpire,
}: {
  chosenTime: string;
  currentTime: string | null;
  onExpire: () => void;
}) {
  const t = useTranslations("checkin.panel");
  const [minutesLeft, setMinutesLeft] = useState(Math.ceil(OTHER_CLASS_MS / 60_000));
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      const left = OTHER_CLASS_MS - (Date.now() - start);
      if (left <= 0) expire.current();
      setMinutesLeft(Math.max(1, Math.ceil(left / 60_000)));
    }, 5_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex w-full flex-col gap-1 rounded-2xl border-[1.5px] border-gold bg-gold-soft px-6 py-4">
      <p className="text-[19px] font-semibold text-foreground">{t("otherClass", { time: chosenTime })}</p>
      {currentTime ? (
        <p className="text-body text-muted-foreground">{t("returnIn", { time: currentTime, minutes: minutesLeft })}</p>
      ) : null}
    </div>
  );
}
