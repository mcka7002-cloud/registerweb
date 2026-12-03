import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanPlace, reportError } from "./report-error";

describe("cleanPlace", () => {
  it("strips the query string and the hash", () => {
    expect(cleanPlace("/portal?invite=abc&next=/x")).toBe("/portal");
    expect(cleanPlace("/login#token")).toBe("/login");
  });

  it("replaces every uuid with :id", () => {
    const id = "0b6f2a0e-3f5d-4c1a-9f62-6f0a5d1c2b3e";
    expect(cleanPlace(`/students/${id}/card/${id.toUpperCase()}`)).toBe("/students/:id/card/:id");
  });
});

describe("reportError", () => {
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

  it("sends the cleaned place, the code and the digest to log_app_error", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await reportError("/portal?invite=secret", "RENDER", "123");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://db.test/rest/v1/rpc/log_app_error");
    expect(JSON.parse(String(init?.body))).toEqual({ p_place: "/portal", p_code: "RENDER", p_digest: "123" });
  });

  it("resolves when the database cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    await expect(reportError("/portal", "RENDER")).resolves.toBeUndefined();
  });

  it("resolves when the settings are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    await expect(reportError("/portal", "RENDER")).resolves.toBeUndefined();
  });
});
