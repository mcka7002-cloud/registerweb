"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { UserRow } from "../queries";
import { assignable } from "../user-filter";
import { DataTable, TD, TH } from "./data-table";
import { UserAccessDialog } from "./user-access-dialog";
import { UserAccessForm } from "./user-access-form";

const FOCUS = "focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";

/**
 * The accounts: from lg a table whose selected row is edited in the panel beside it; below lg short rows that open the
 * same form in a dialog.
 */
export function UserList({
  users,
  branches,
  meId,
}: {
  users: UserRow[];
  branches: { id: string; code: string; name: string }[];
  meId: string;
}) {
  const t = useTranslations("admin.users");
  const tc = useTranslations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [resets, setResets] = useState(0);
  // A save or a new filter can drop the selected account from the list.
  const selected = users.find((u) => u.id === selectedId) ?? users[0];

  const branchText = (u: UserRow) =>
    u.role === "admin"
      ? t("allBranchesShort")
      : u.branch_ids.length === 0
        ? t("noBranches")
        : u.branch_ids.map((id) => branches.find((b) => b.id === id)?.code ?? "?").join(", ");
  const pill = (u: UserRow) => (
    <StatusPill tone={u.role === "admin" ? "gold" : u.role === "customer" ? "neutral" : "ok"}>
      {tc(`roles.${assignable(u.role)}`)}
    </StatusPill>
  );

  return (
    <>
      <ul className="overflow-hidden rounded-2xl border bg-card lg:hidden">
        {users.map((u) => (
          <li key={u.id} className="border-t first:border-t-0">
            <UserAccessDialog
              user={u}
              branches={branches}
              isSelf={u.id === meId}
              trigger={
                <button type="button" className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted", FOCUS)}>
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="grid">
                      <span className="font-medium break-words">{u.full_name}</span>
                      <span className="text-meta break-all text-muted-foreground">{u.email}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
                      {pill(u)}
                      {branchText(u)}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-subtle-foreground" aria-hidden />
                </button>
              }
            />
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 max-lg:hidden">
        <DataTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={TH}>{t("name")}</TableHead>
              <TableHead className={cn(TH, "w-[170px]")}>{t("role")}</TableHead>
              <TableHead className={cn(TH, "w-[130px]")}>{t("branches")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const active = u.id === selected?.id;
              return (
                <TableRow key={u.id} data-state={active ? "selected" : undefined} className="cursor-pointer" onClick={() => setSelectedId(u.id)}>
                  <TableCell className={cn(TD, "py-1.5 whitespace-normal")}>
                    {/* The keyboard way to select the row; its click bubbles to the row. */}
                    <button type="button" aria-pressed={active} className={cn("min-h-11 rounded-sm text-left", FOCUS)}>
                      <span className={cn("block font-medium", active && "text-primary")}>{u.full_name}</span>
                      <span className="block text-meta break-all text-muted-foreground">{u.email}</span>
                    </button>
                  </TableCell>
                  <TableCell className={TD}>{pill(u)}</TableCell>
                  <TableCell className={cn(TD, "text-muted-foreground")}>{branchText(u)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </DataTable>

        {selected ? (
          <aside aria-label={t("editTitle")} className="sticky top-4 overflow-hidden rounded-2xl border bg-card">
            <div className="border-b px-4 py-3">
              <h2 className="font-semibold break-words">{selected.full_name}</h2>
              <p className="text-meta break-all text-muted-foreground">{selected.email}</p>
            </div>
            <div className="p-4">
              <UserAccessForm
                key={`${selected.id}:${selected.role}:${selected.branch_ids.join()}:${resets}`}
                user={selected}
                branches={branches}
                isSelf={selected.id === meId}
                onCancel={() => setResets((n) => n + 1)}
              />
            </div>
          </aside>
        ) : null}
      </div>
    </>
  );
}
