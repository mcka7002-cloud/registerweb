"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveUserAccess } from "../actions";
import type { UserRow } from "../queries";
import { useRunAction } from "../use-run-action";
import { ASSIGNABLE_ROLES, assignable, type Assignable } from "../user-filter";
import { CheckboxField } from "./checkbox-field";

/** Roles that work in specific branches; admins see every branch and customers none. */
const BRANCH_ROLES: Assignable[] = ["teacher", "kiosk"];

export interface UserAccessProps {
  user: UserRow;
  isSelf: boolean;
  branches: { id: string; code: string; name: string }[];
}

/**
 * Role and branches of one account, used by the phone dialog and the desktop side panel. It starts from the values it
 * is mounted with, so give it a new `key` to reset it.
 */
export function UserAccessForm({ user, branches, isSelf, onCancel, onSaved }: UserAccessProps & { onCancel: () => void; onSaved?: () => void }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations();
  const id = useId();
  const [role, setRole] = useState<Assignable>(assignable(user.role));
  const [branchIds, setBranchIds] = useState<string[]>(user.branch_ids);
  const { pending, run } = useRunAction();

  function toggle(branchId: string, on: boolean) {
    setBranchIds((ids) => (on ? [...ids, branchId] : ids.filter((x) => x !== branchId)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => saveUserAccess({ profile_id: user.id, role, branch_ids: BRANCH_ROLES.includes(role) ? branchIds : [] }),
      () => {
        toast.success(tc("status.saved"));
        onSaved?.();
      },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <fieldset className="grid gap-1" disabled={isSelf} aria-describedby={isSelf ? `${id}-self` : undefined}>
        <legend className="mb-1 text-meta font-semibold">{t("role")}</legend>
        {ASSIGNABLE_ROLES.map((r) => (
          <label key={r} className="flex min-h-11 items-center gap-2.5 text-label has-disabled:text-muted-foreground">
            <input
              type="radio"
              name={`${id}-role`}
              value={r}
              checked={role === r}
              onChange={() => setRole(r)}
              className="size-[18px] accent-primary"
            />
            {tc(`roles.${r}`)}
          </label>
        ))}
        {isSelf ? (
          <p id={`${id}-self`} className="text-help text-muted-foreground">
            {t("selfRoleHint")}
          </p>
        ) : null}
      </fieldset>
      {BRANCH_ROLES.includes(role) ? (
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-meta font-semibold">{t("branches")}</legend>
          {branches.map((b) => (
            <CheckboxField
              key={b.id}
              id={`${id}-${b.id}`}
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
      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" size="lg" onClick={onCancel}>
          {tc("actions.cancel")}
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {tc("actions.save")}
        </Button>
      </div>
    </form>
  );
}
