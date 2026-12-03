import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const answer = (body: unknown, status = 200) =>
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("answers 200 and nothing but ok when the database says so", async () => {
    answer({ ok: true, errors_1h: 2, nightly_ok: true });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true });
  });

  it("answers 503 without the reason when the database says no", async () => {
    answer({ ok: false, errors_1h: 9, nightly_ok: true });
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false });
  });

  it("answers 503 when the check itself fails", async () => {
    answer({ message: "boom" }, 400);
    expect((await GET()).status).toBe(503);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    expect((await GET()).status).toBe(503);
  });
});
