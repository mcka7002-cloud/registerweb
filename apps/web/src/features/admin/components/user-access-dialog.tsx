"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Role } from "@/lib/auth";
import { saveUserAccess } from "../actions";
import type { UserRow } from "../queries";
import { useRunAction } from "../use-run-action";
import { CheckboxField } from "./checkbox-field";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";

/** The retired role stays in the database enum but nobody may have it (check `profiles_role_no_manager`). */
type Assignable = Exclude<Role, "branch_manager">;
const assignable = (r: Role): Assignable => (r === "branch_manager" ? "teacher" : r);
const ROLES: Assignable[] = ["admin", "teacher", "customer", "kiosk"];
/** Roles that work in specific branches; admins see every branch and customers none. */
const BRANCH_ROLES: Assignable[] = ["teacher", "kiosk"];

export function UserAccessDialog({
  user,
  branches,
  isSelf,
}: {
  user: UserRow;
  isSelf: boolean;
  branches: { id: string; code: string; name: string }[];
}) {
  const t = useTranslations("admin.users");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Assignable>(assignable(user.role));
  const [branchIds, setBranchIds] = useState<string[]>(user.branch_ids);
  const { pending, run } = useRunAction();

  function onOpenChange(next: boolean) {
    if (next) {
      setRole(assignable(user.role));
      setBranchIds(user.branch_ids);
    }
    setOpen(next);
  }

  function toggle(id: string, on: boolean) {
    setBranchIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () =>
        saveUserAccess({
          profile_id: user.id,
          role,
          branch_ids: BRANCH_ROLES.includes(role) ? branchIds : [],
        }),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          {t("edit")}
        </Button>
      </DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader className="gap-1">
            <DialogTitle className={DIALOG_TITLE_CLASS}>{t("editTitle")}</DialogTitle>
            <DialogDescription className="text-label">
              {user.full_name} · {user.email}
            </DialogDescription>
          </DialogHeader>
          <Field label={t("role")} htmlFor={`u-role-${user.id}`} hint={isSelf ? t("selfRoleHint") : undefined}>
            <Select value={role} onValueChange={(v) => setRole(v as Assignable)} disabled={isSelf}>
              <SelectTrigger id={`u-role-${user.id}`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {tc(`roles.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {BRANCH_ROLES.includes(role) ? (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-meta font-semibold">{t("branches")}</legend>
              {branches.map((b) => (
                <CheckboxField
                  key={b.id}
                  id={`u-${user.id}-${b.id}`}
                  label={`${b.code} · ${b.name}`}
                  checked={branchIds.includes(b.id)}
                  onChange={(on) => toggle(b.id, on)}
                />
              ))}
              <p className="text-help text-muted-foreground">{t("branchesHint")}</p>
            </fieldset>
          ) : (
            <p className="rounded-md bg-muted p-3.5 text-meta text-muted-foreground">
              {t(role === "admin" ? "allBranches" : "customerNoBranches")}
            </p>
          )}
          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {tc("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
