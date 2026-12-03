import { beforeEach, describe, expect, it, vi } from "vitest";
import { putFile } from "./store";

const { put, reportError } = vi.hoisted(() => ({ put: vi.fn(), reportError: vi.fn(async () => {}) }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: { FILES: { put } } }) }));
vi.mock("@/lib/report-error", () => ({ reportError }));

describe("putFile", () => {
  const file = new File(["x"], "slip.jpg", { type: "image/jpeg" });
  beforeEach(() => vi.clearAllMocks());

  it("stores the file under its bucket", async () => {
    await putFile("slips", "user-1/a.jpg", file);
    expect(put).toHaveBeenCalledExactlyOnceWith("slips/user-1/a.jpg", expect.any(ArrayBuffer), { httpMetadata: { contentType: "image/jpeg" } });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("reports a failed upload by bucket, without the path, and still throws", async () => {
    put.mockRejectedValue(new Error("R2 is down"));
    await expect(putFile("slips", "user-1/a.jpg", file)).rejects.toThrow("R2 is down");
    expect(reportError).toHaveBeenCalledExactlyOnceWith("files:slips", "UPLOAD_FAILED");
  });
});
