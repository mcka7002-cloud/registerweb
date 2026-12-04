"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRightLeft, CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { classTypesText } from "@/lib/class-label";
import { cn, errorKey } from "@/lib/utils";
import { moveStudent } from "../actions";
import type { MoveBranchProps } from "./move-branch-button";

/** Shown under the field it is about, or (`form`) above the buttons. */
type Problems = Partial<Record<"branch" | "packages" | "reason" | "form", string>>;

/** D3d · ย้ายไปอีกสาขา: the new branch, the packages that are not used up, what the move changes, and the reason. */
export function MoveBranchDialog({
  studentId,
  studentName,
  branchName,
  packages,
  upcomingBookings,
  targets,
}: Omit<MoveBranchProps, "branchId"> & { targets: { id: string; name: string }[] }) {
  const t = useTranslations("move");
  const tc = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState("");
  const [withPackages, setWithPackages] = useState(false);
  const [reason, setReason] = useState("");
  const [problems, setProblems] = useState<Problems>({});
  const [pending, startTransition] = useTransition();

  const target = targets.find((b) => b.id === branch);
  const left = packages.map((p) => (p.remaining === null ? p.label : t("packageLeft", { label: p.label, count: p.remaining })));
  const clear = (...fields: (keyof Problems)[]) =>
    setProblems((p) => ({ ...p, ...Object.fromEntries(fields.map((f) => [f, undefined])) }));

  function onOpenChange(next: boolean) {
    if (next) {
      setBranch(targets.length === 1 ? targets[0].id : "");
      setWithPackages(false);
      setReason("");
      setProblems({});
    }
    setOpen(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: Problems = {
      branch: target ? undefined : t("branchRequired"),
      reason: reason.trim() ? undefined : tc("errors.REASON_REQUIRED"),
    };
    setProblems(found);
    if (!target || found.reason) return;

    startTransition(async () => {
      // Whether the packages must move along is for the database to say (PACKAGE_ACTIVE).
      const res = await moveStudent({ studentId, branchId: target.id, withPackages, reason });
      if (res.ok) {
        toast.success(t("done", { branch: target.name, count: res.data.cancelled }));
        setOpen(false);
        return;
      }
      if (res.code === "PACKAGE_ACTIVE") setProblems({ packages: tc("errors.PACKAGE_ACTIVE") });
      else if (res.code === "REASON_REQUIRED") setProblems({ reason: tc("errors.REASON_REQUIRED") });
      else if (res.code === "ORDER_PENDING") setProblems({ form: t("problems.slipWaiting") });
      else if (res.code === "SAME_BRANCH") setProblems({ form: t("problems.sameBranch", { branch: target.name }) });
      else if (res.missing?.length)
        setProblems({ form: t("problems.noClassType", { branch: target.name, types: classTypesText(tc, res.missing) }) });
      else setProblems({ form: tc(errorKey(res.code)) });
      // The page may be older than the answer: a package sold or a move made by someone else in the meantime.
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="mt-2 min-h-11 w-fit">
          <ArrowRightLeft aria-hidden /> {t("button")}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-[640px] sm:p-8">
        <form onSubmit={submit} noValidate className="grid min-w-0 gap-4">
          <DialogHeader>
            <DialogTitle className="text-left text-2xl leading-[1.35] break-words">{t("title", { name: studentName })}</DialogTitle>
          </DialogHeader>

          <Field label={t("branch")} htmlFor="move-branch" required error={problems.branch}>
            <Select
              value={target?.id ?? ""}
              onValueChange={(v) => {
                setBranch(v);
                clear("branch", "form");
              }}
            >
              <SelectTrigger
                id="move-branch"
                className="w-full"
                aria-required
                aria-invalid={problems.branch ? true : undefined}
                aria-describedby={problems.branch ? "move-branch-error" : undefined}
              >
                <SelectValue placeholder={t("branchPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {targets.map((b) => (
                  <SelectItem key={b.id} value={b.id} className="min-h-11">
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {packages.length > 0 ? (
            <>
              <div className="flex items-start gap-2.5 rounded-md bg-warning p-3.5 text-meta">
                <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning-foreground" aria-hidden />
                {packages.length === 1 ? (
                  <p className="min-w-0">{t("activeOne", { package: left[0] })}</p>
                ) : (
                  <div className="grid min-w-0 gap-1">
                    <p>{t("activeMany", { count: packages.length })}</p>
                    <ul className="list-disc pl-5">
                      {packages.map((p, i) => (
                        <li key={p.id}>{left[i]}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div className="grid gap-1.5">
                <label
                  className={cn(
                    "flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 p-4 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                    withPackages && "border-foreground",
                    problems.packages && "border-primary",
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-[22px] shrink-0 accent-foreground outline-none"
                    checked={withPackages}
                    aria-invalid={problems.packages ? true : undefined}
                    aria-describedby={problems.packages ? "move-packages-error" : undefined}
                    onChange={(e) => {
                      setWithPackages(e.target.checked);
                      clear("packages", "form");
                    }}
                  />
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-body font-medium">{t("withPackages")}</span>
                    <span className="text-meta text-muted-foreground">{t("withPackagesHint", { branch: target?.name ?? t("newBranch") })}</span>
                  </span>
                </label>
                {problems.packages ? (
                  <p id="move-packages-error" role="alert" className="text-label font-semibold text-primary">
                    {problems.packages}
                  </p>
                ) : null}
              </div>
            </>
          ) : null}

          <DialogDescription className="text-meta">{t("effect", { branch: branchName, count: upcomingBookings })}</DialogDescription>

          <Field label={t("reason")} htmlFor="move-reason" required error={problems.reason}>
            <Input
              id="move-reason"
              value={reason}
              maxLength={500}
              autoComplete="off"
              placeholder={t("reasonPlaceholder")}
              aria-required
              aria-invalid={problems.reason ? true : undefined}
              aria-describedby={problems.reason ? "move-reason-error" : undefined}
              onChange={(e) => {
                setReason(e.target.value);
                clear("reason");
              }}
            />
          </Field>

          {problems.form ? (
            <p role="alert" className="flex items-start gap-2.5 rounded-md bg-primary-soft p-3.5 text-label font-semibold text-primary">
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="min-w-0">{problems.form}</span>
            </p>
          ) : null}

          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
