"use server";

import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc, type RpcResult } from "@/lib/rpc";

export interface InviteQr {
  id: string;
  token: string;
  expires_at: string;
}

const INVALID: RpcResult<never> = { ok: false, code: "INVALID_INPUT" };
const uuid = z.guid();
const name = z.string().trim().min(1).max(100);

export async function addKioskStudent(branchId: string, first: string, last: string): Promise<RpcResult<InviteQr>> {
  await requireRole("kiosk", ...STAFF_ROLES);
  const parsed = z.object({ branchId: uuid, first: name, last: name }).safeParse({ branchId, first, last });
  if (!parsed.success) return { ok: false, code: "NAME_REQUIRED" };
  return callRpc<InviteQr>("add_kiosk_student", {
    p_branch: parsed.data.branchId,
    p_first: parsed.data.first,
    p_last: parsed.data.last,
  });
}

export async function renewKioskStudent(id: string): Promise<RpcResult<InviteQr>> {
  await requireRole("kiosk", ...STAFF_ROLES);
  if (!uuid.safeParse(id).success) return INVALID;
  return callRpc<InviteQr>("renew_kiosk_student", { p_invite: id });
}

export async function deleteKioskStudent(id: string): Promise<RpcResult<unknown>> {
  await requireRole(...STAFF_ROLES);
  if (!uuid.safeParse(id).success) return INVALID;
  return callRpc("delete_kiosk_student", { p_invite: id });
}
