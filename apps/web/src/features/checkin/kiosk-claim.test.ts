import { describe, expect, it } from "vitest";
import { afterAnswer, afterFailure, claimKey, minutesLeft, readKioskClaim, type KioskClaim, type ShownClaim } from "./kiosk-claim";

const SHOW_UNTIL = Date.parse("2026-12-05T10:10:00Z");
const min = 60_000;
const claim: KioskClaim = {
  student_id: "s1",
  token: "ab12".repeat(8),
  name: "ปลื้ม",
  show_until: "2026-12-05T10:10:00Z",
};
const shown: ShownClaim = { claim, seenAt: SHOW_UNTIL - 5 * min };

describe("readKioskClaim", () => {
  it("takes what kiosk_claim returns, null when there is nothing to show", () => {
    expect(readKioskClaim(claim)).toEqual(claim);
    expect(readKioskClaim(null)).toBeNull();
  });

  it("shows nothing for an answer it does not know", () => {
    expect(readKioskClaim({ token: claim.token })).toBeNull();
    expect(readKioskClaim("x")).toBeNull();
  });
});

describe("afterAnswer", () => {
  it("shows the QR of the answer and takes it away when the server has none", () => {
    expect(afterAnswer(claim, null, SHOW_UNTIL)).toEqual({ claim, seenAt: SHOW_UNTIL });
    expect(afterAnswer(null, null, SHOW_UNTIL)).toBeNull();
  });

  it("keeps a QR closed on this iPad closed, until a teacher opens it again", () => {
    const closed = claimKey(claim);
    expect(afterAnswer(claim, closed, SHOW_UNTIL)).toBeNull();
    expect(afterAnswer({ ...claim, show_until: "2026-12-05T10:20:00Z" }, closed, SHOW_UNTIL)).not.toBeNull();
    expect(afterAnswer({ ...claim, token: "f".repeat(32) }, closed, SHOW_UNTIL)).not.toBeNull();
  });
});

describe("afterFailure (no internet)", () => {
  it("changes nothing before show_until", () => {
    expect(afterFailure(shown, SHOW_UNTIL - 1)).toBe(shown);
    expect(afterFailure(null, SHOW_UNTIL)).toBeNull();
  });

  it("takes the QR away after show_until", () => {
    expect(afterFailure(shown, SHOW_UNTIL)).toBeNull();
  });

  it("does not trust a clock that runs ahead while the server still said to show it", () => {
    const ahead = SHOW_UNTIL + 30 * min;
    expect(afterFailure({ claim, seenAt: ahead }, ahead + 5_000)).not.toBeNull();
    expect(afterFailure({ claim, seenAt: ahead }, ahead + 30_000)).toBeNull();
  });

  it("takes it away 10 minutes after the last answer when the clock runs behind", () => {
    const behind = SHOW_UNTIL - 60 * min;
    expect(afterFailure({ claim, seenAt: behind }, behind + 9 * min)).not.toBeNull();
    expect(afterFailure({ claim, seenAt: behind }, behind + 10 * min)).toBeNull();
  });
});

describe("minutesLeft", () => {
  it("counts down in whole minutes, from 10 to 1", () => {
    expect(minutesLeft(claim, SHOW_UNTIL - 10 * min)).toBe(10);
    expect(minutesLeft(claim, SHOW_UNTIL - 9.5 * min)).toBe(10);
    expect(minutesLeft(claim, SHOW_UNTIL - 61_000)).toBe(2);
    expect(minutesLeft(claim, SHOW_UNTIL + min)).toBe(1);
    expect(minutesLeft(claim, SHOW_UNTIL - 60 * min)).toBe(10);
  });
});
