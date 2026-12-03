"use server";

import { toBuffer } from "bwip-js/node";
import { z } from "zod";
import { putFile } from "@/lib/files/store";
import { callRpc, type RpcResult } from "@/lib/rpc";
import { devToolsEnabled } from "./enabled";
import { SETUP_NAMES, type NightlyResult, type SetupResult } from "./setups";

const setupName = z.enum(SETUP_NAMES);

/** Creates one set of test data. Local only: the function exists only where the local seed was loaded. */
export async function runSetup(name: string): Promise<RpcResult<SetupResult>> {
  if (!devToolsEnabled()) return { ok: false, code: "DEV_ONLY" };
  const parsed = setupName.safeParse(name);
  if (!parsed.success) return { ok: false, code: "BAD_INPUT" };

  const res = await callRpc<SetupResult & { slip_path?: string }>("dev_setup", { p_name: parsed.data });
  if (!res.ok) return res;
  const { slip_path: slipPath, ...data } = res.data;
  if (slipPath) {
    try {
      await putFile("slips", slipPath, await sampleSlip());
    } catch (err) {
      console.error("[runSetup] sample slip", err);
      return { ok: false, code: "SLIP_NOT_SAVED" };
    }
  }
  return { ok: true, data };
}

/** Runs the nightly job as if it were `date` (YYYY-MM-DD). */
export async function runNightly(date: string): Promise<RpcResult<NightlyResult>> {
  if (!devToolsEnabled()) return { ok: false, code: "DEV_ONLY" };
  if (!z.iso.date().safeParse(date).success) return { ok: false, code: "BAD_INPUT" };
  return callRpc<NightlyResult>("dev_nightly", { p_date: date });
}

/** A picture that is clearly not a real slip. */
async function sampleSlip(): Promise<File> {
  const png = await toBuffer({
    bcid: "code128",
    text: "SAMPLE-SLIP",
    alttext: "SAMPLE SLIP  3,500.00 THB",
    includetext: true,
    textxalign: "center",
    scale: 4,
    height: 40,
    padding: 10,
    backgroundcolor: "FFFFFF",
  });
  return new File([new Uint8Array(png)], "sample-slip.png", { type: "image/png" });
}
