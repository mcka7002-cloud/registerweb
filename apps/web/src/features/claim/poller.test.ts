import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoller } from "./poller";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createPoller", () => {
  it("asks once, then only every `ms`", async () => {
    const ask = vi.fn(async () => {});
    void createPoller(ask, 60_000, () => true).wake();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(ask).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("wake asks now and starts the wait again", async () => {
    const ask = vi.fn(async () => {});
    const poller = createPoller(ask, 60_000, () => true);
    void poller.wake();
    await vi.advanceTimersByTimeAsync(30_000);
    void poller.wake();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("a wake during a request gives exactly one more round after it", async () => {
    let answer = () => {};
    const ask = vi.fn(() => new Promise<void>((done) => (answer = done)));
    const poller = createPoller(ask, 60_000, () => true);
    void poller.wake();
    void poller.wake();
    void poller.wake();
    expect(ask).toHaveBeenCalledTimes(1);
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("does not ask while the page is hidden or after stop", async () => {
    const ask = vi.fn(async () => {});
    let visible = false;
    const poller = createPoller(ask, 60_000, () => visible);
    void poller.wake();
    expect(ask).not.toHaveBeenCalled();
    visible = true;
    void poller.wake();
    await vi.advanceTimersByTimeAsync(0);
    poller.stop();
    void poller.wake();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
