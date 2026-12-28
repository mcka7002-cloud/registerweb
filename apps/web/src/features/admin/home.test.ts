import { describe, expect, it } from "vitest";
import { openRegistrations } from "./home";

describe("openRegistrations", () => {
  it("keeps the applications still waiting for a next step, in the order given", () => {
    const rows = ["pending", "approved", "trial_booked", "rejected"].map((status) => ({ status }));
    expect(openRegistrations(rows).map((r) => r.status)).toEqual(["pending", "trial_booked"]);
  });
});
