import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import register from "../../../messages/th/register.json";
import { CONSENT_VERSION, consentAnswer, consentStates, type ConsentLogRow } from "./consent";

const row = (id: number, kind: string, granted: boolean, extra: Partial<ConsentLogRow> = {}): ConsentLogRow => ({
  id,
  kind,
  granted,
  version: "2026-12",
  note: null,
  registration_id: "r1",
  created_at: `2026-12-0${id}T03:00:00Z`,
  ...extra,
});
const stored = {
  pdpa: { granted: true, at: "2026-11-01T03:00:00Z" },
  health: { granted: false, at: null },
  publish: { granted: true, at: null },
};
const state = (kind: string, rows: ConsentLogRow[]) => consentStates(rows, stored).find((c) => c.kind === kind);

describe("consentStates", () => {
  it("lists the general, health and publish consents in that order", () => {
    expect(consentStates([], stored).map((c) => c.kind)).toEqual(["pdpa", "health", "publish"]);
  });

  it("takes state, date and version from the latest row of each kind, whatever order the rows come in", () => {
    const rows = [row(4, "health", false, { registration_id: null }), row(2, "health", true), row(1, "pdpa", true), row(3, "publish", false)];
    expect(state("health", rows)).toMatchObject({ granted: false, at: "2026-12-04T03:00:00Z", version: "2026-12" });
    expect(state("health", [...rows].reverse())).toMatchObject({ granted: false, at: "2026-12-04T03:00:00Z" });
    expect(state("publish", rows)).toMatchObject({ granted: false, at: "2026-12-03T03:00:00Z" });
  });

  it("falls back to what the student or application holds when there is no row, without a version", () => {
    expect(state("pdpa", [])).toEqual({ kind: "pdpa", granted: true, at: "2026-11-01T03:00:00Z", version: null, note: null, withdrawn: false });
    expect(state("publish", [])).toMatchObject({ granted: true, at: null, version: null });
  });

  it("keeps the version empty for a row from before versions were stored", () => {
    expect(state("pdpa", [row(1, "pdpa", true, { version: null })])).toMatchObject({ at: "2026-12-01T03:00:00Z", version: null });
  });

  it("tells a later withdrawal from a box that was never ticked on the application", () => {
    expect(state("health", [row(1, "health", false)])?.withdrawn).toBe(false);
    expect(state("health", [row(1, "health", true), row(2, "health", false, { registration_id: null })])?.withdrawn).toBe(true);
    expect(state("health", [row(1, "health", true, { registration_id: null })])?.withdrawn).toBe(false);
  });

  it("keeps the source that staff typed for a paper form", () => {
    expect(state("health", [row(1, "health", true, { registration_id: null, note: "แบบฟอร์มกระดาษ" })])?.note).toBe("แบบฟอร์มกระดาษ");
  });
});

describe("consentAnswer", () => {
  const never = { granted: false, at: null };
  it("tells a child nobody asked (an imported student) from a parent who said no", () => {
    const [pdpa, health] = consentStates([row(1, "health", false)], { pdpa: never, health: never, publish: never });
    expect(consentAnswer(pdpa!)).toBe("unknown");
    expect(consentAnswer(health!)).toBe("no");
  });

  it("is yes for a stored consent without a date, as older students have for publishing", () => {
    const publish = consentStates([], { pdpa: never, health: never, publish: { granted: true, at: null } })[2];
    expect(consentAnswer(publish!)).toBe("yes");
  });
});

describe("the consent texts of an adult (#110)", () => {
  it("speak for the student, never for a child or a parent", () => {
    const { pdpaTitle, pdpa, healthTitle, health, publishTitle, publish } = register.adult;
    for (const text of [pdpaTitle, pdpa, healthTitle, health, publishTitle, publish]) {
      expect(text).toContain("ฉัน");
      expect(text).not.toMatch(/ผู้ปกครอง|ลูก/);
    }
  });
});

describe("the archive of consent texts", () => {
  it("holds every text of the current version, word for word", () => {
    const file = path.resolve(__dirname, `../../../../../docs/privacy/consent-${CONSENT_VERSION}-th.md`);
    const archive = readFileSync(file, "utf8");
    for (const texts of [register.fields, register.adult]) {
      const { pdpaTitle, pdpa, healthTitle, health, publishTitle, publish } = texts;
      for (const text of [pdpaTitle, pdpa, healthTitle, health, publishTitle, publish]) expect(archive).toContain(text);
    }
  });
});
