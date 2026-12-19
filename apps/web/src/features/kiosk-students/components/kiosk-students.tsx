"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Plus, QrCode, RotateCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { usePoll } from "@/features/claim/use-poll";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorKey } from "@/lib/utils";
import { addKioskStudent, deleteKioskStudent, renewKioskStudent } from "../actions";
import { applyUrl, readList, stateOf, type KioskStudent, type KioskStudentList } from "../list";

const TONE = { waiting: "warn", used: "ok", expired: "neutral" } as const;

function InviteQrImage({ token, alt }: { token: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let stale = false;
    (async () => {
      const { default: QRCode } = await import("qrcode");
      const svg = await QRCode.toString(applyUrl(window.location.origin, token), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      if (!stale) setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
    })().catch((err) => console.error("[InviteQrImage]", err));
    return () => {
      stale = true;
    };
  }, [token]);
  return (
    <div className="mx-auto aspect-square w-full max-w-[360px] rounded-[18px] border bg-white p-6">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL made here
        <img src={src} alt={alt} className="size-full" />
      ) : (
        <div className="size-full rounded-md bg-muted" />
      )}
    </div>
  );
}

/**
 * The entries of "เพิ่มนักเรียนเดิม" on the kiosk: add by name, show the QR (again as often as needed), reissue an expired
 * one, and (staff) delete. Read from the browser every 5 seconds, so "กรอกแล้ว" appears by itself.
 */
export function KioskStudents({ branchId, initial, canDelete }: { branchId: string; initial: KioskStudentList; canDelete: boolean }) {
  const t = useTranslations("kioskStudents");
  const tRoot = useTranslations();
  const [list, setList] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [shownId, setShownId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<KioskStudent | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const query = createBrowserClient().rpc("kiosk_students", { p_branch: branchId });
      const { data, error } = await (signal ? query.abortSignal(signal) : query);
      const next = error ? null : readList(data);
      if (next) setList(next);
    },
    [branchId],
  );
  usePoll(load, 5000);

  const say = (code: string) => toast.error(t.has(`errors.${code}`) ? t(`errors.${code}`) : tRoot(errorKey(code)));

  function act(run: () => Promise<{ ok: true; data: unknown } | { ok: false; code: string }>, done: (data: unknown) => void) {
    startTransition(async () => {
      try {
        const res = await run();
        if (!res.ok) say(res.code);
        else {
          await load();
          done(res.data);
        }
      } catch (err) {
        console.error("[KioskStudents]", err);
        say("NETWORK");
      }
    });
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!first.trim() || !last.trim()) return say("NAME_REQUIRED");
    act(
      () => addKioskStudent(branchId, first, last),
      (data) => {
        setAdding(false);
        setFirst("");
        setLast("");
        setShownId((data as { id: string }).id);
      },
    );
  }

  const now = Date.now();
  const shown = list.items.find((s) => s.id === shownId) ?? null;
  const nameOf = (s: KioskStudent) => `${s.first_name} ${s.last_name}`;

  return (
    <div className="flex flex-col gap-4">
      {list.enabled ? (
        <Button size="lg" className="min-h-[60px] w-fit px-8 text-xl" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> {t("add")}
        </Button>
      ) : (
        <p role="status" className="rounded-md bg-warning p-4 text-label">
          {t("off")}
        </p>
      )}

      {list.items.length === 0 ? <p className="text-xl text-muted-foreground">{t("empty")}</p> : null}
      <ul className="grid gap-3">
        {list.items.map((s) => {
          const state = stateOf(s, now);
          return (
            <li key={s.id}>
              <Card className="flex flex-row flex-wrap items-center gap-3 p-4">
                <span className="min-w-0 flex-1 text-xl font-semibold break-words">{nameOf(s)}</span>
                <StatusPill tone={TONE[state]}>{t(state)}</StatusPill>
                {state === "waiting" ? (
                  <Button variant="outline" size="lg" onClick={() => setShownId(s.id)}>
                    <QrCode aria-hidden /> {t("showQr")}
                  </Button>
                ) : null}
                {state === "expired" && list.enabled ? (
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={pending}
                    onClick={() => act(() => renewKioskStudent(s.id), () => setShownId(s.id))}
                  >
                    <RotateCw aria-hidden /> {t("renew")}
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button variant="ghost" size="lg" onClick={() => setRemoving(s)}>
                    <Trash2 aria-hidden /> {t("delete")}
                  </Button>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ul>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="leading-snug">{t("addTitle")}</DialogTitle>
            <DialogDescription>{t("addHint")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={add} className="grid gap-4">
            <Field label={t("firstName")} htmlFor="ko-first" required>
              <Input id="ko-first" value={first} maxLength={100} autoComplete="off" onChange={(e) => setFirst(e.target.value)} />
            </Field>
            <Field label={t("lastName")} htmlFor="ko-last" required>
              <Input id="ko-last" value={last} maxLength={100} autoComplete="off" onChange={(e) => setLast(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="outline" size="lg" onClick={() => setAdding(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" size="lg" disabled={pending}>
                {t("ok")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={shown !== null} onOpenChange={(open) => (open ? null : setShownId(null))}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          {shown ? (
            <>
              <DialogHeader className="pr-8 text-left">
                <DialogTitle className="leading-snug">{t("qrTitle", { name: nameOf(shown) })}</DialogTitle>
                <DialogDescription>{t("qrHint")}</DialogDescription>
              </DialogHeader>
              {shown.token && stateOf(shown, now) === "waiting" ? (
                <InviteQrImage token={shown.token} alt={t("qrAlt", { name: nameOf(shown) })} />
              ) : (
                <p role="status" className="py-10 text-center text-xl font-semibold">
                  {t(stateOf(shown, now))}
                </p>
              )}
              <Button type="button" variant="secondary" size="lg" onClick={() => setShownId(null)}>
                {t("close")}
              </Button>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={removing !== null} onOpenChange={(open) => (open ? null : setRemoving(null))}>
        <DialogContent>
          {removing ? (
            <>
              <DialogHeader className="pr-8 text-left">
                <DialogTitle className="leading-snug">{t("deleteTitle", { name: nameOf(removing) })}</DialogTitle>
                <DialogDescription>{t("deleteBody")}</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <Button type="button" variant="outline" size="lg" onClick={() => setRemoving(null)}>
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  disabled={pending}
                  onClick={() => act(() => deleteKioskStudent(removing.id), () => setRemoving(null))}
                >
                  {t("delete")}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
