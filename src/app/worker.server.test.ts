import { expect, it, vi } from "vitest";
import { startWorkerLoop } from "@/app/worker.server";
import { health } from "@/routes/api/health";
import { hasFreshHeartbeat } from "@/shared/worker/heartbeat.server";

it("polls without overlap and stops supervising outstanding sends after four seconds", async () => {
  vi.useFakeTimers();
  const clock = { now: () => Date.now() };
  const SEND_DURATION_MS = 10_000;
  let mayPersist = false;
  const process = vi.fn();
  const watch = vi.fn(() => true);
  const close = vi.fn();
  const deliver = vi.fn(async (canPersist: () => boolean) => {
    await new Promise<void>((resolve) => setTimeout(resolve, SEND_DURATION_MS));
    mayPersist = canPersist();
  });
  const createJobs = vi.fn(() => ({ process, watch, close, deliver }));
  const options = { createJobs, clock, elapsedClock: clock, log: vi.fn() };
  const stop = startWorkerLoop(options);
  try {
    expect(startWorkerLoop(options)).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(createJobs).toHaveBeenCalledTimes(1);
    expect(process).toHaveBeenCalledTimes(1);
    expect(watch).toHaveBeenCalledTimes(1);
    const stopped = stop?.();
    expect(hasFreshHeartbeat(clock.now())).toBe(false);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await stopped;
    expect(close).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(SEND_DURATION_MS);
    expect(mayPersist).toBe(false);
    expect(process).toHaveBeenCalledTimes(1);
  } finally {
    await vi.advanceTimersByTimeAsync(SEND_DURATION_MS);
    await stop?.();
    vi.useRealTimers();
  }
});

it("logs a stable code and resumes work after an unexpected failure", async () => {
  vi.useFakeTimers();
  const clock = { now: () => Date.now() };
  const process = vi.fn().mockImplementationOnce(() => {
    throw new TypeError("private details");
  });
  const watch = vi.fn(() => true);
  const log = vi.fn();
  const stop = startWorkerLoop({
    clock,
    elapsedClock: clock,
    log,
    createJobs: () => ({
      process,
      watch,
      close: vi.fn(),
      deliver: async () => {},
    }),
  });
  try {
    expect(log).toHaveBeenCalledExactlyOnceWith("worker_tick_failed");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(hasFreshHeartbeat(clock.now())).toBe(true);
    expect(watch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(watch).toHaveBeenCalledTimes(2);
    await stop?.();
    expect(hasFreshHeartbeat(clock.now())).toBe(false);
    expect(health().status).toBe(503);
  } finally {
    await stop?.();
    vi.useRealTimers();
  }
});

it("keeps backup watches on elapsed time across a forward jump and correction", async () => {
  vi.useFakeTimers({
    toFake: ["Date", "performance", "setInterval", "clearInterval"],
  });
  const start = Date.now();
  const watch = vi.fn(() => true);
  const stop = startWorkerLoop({
    clock: { now: () => Date.now() },
    elapsedClock: { now: () => performance.now() },
    log: vi.fn(),
    createJobs: () => ({
      process: vi.fn(),
      watch,
      close: vi.fn(),
      deliver: async () => {},
    }),
  });
  try {
    await vi.advanceTimersByTimeAsync(59_000);
    vi.setSystemTime(start + 48 * 3_600_000);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(watch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(start + 60_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(watch).toHaveBeenCalledTimes(2);
  } finally {
    await stop?.();
    vi.useRealTimers();
  }
});

it("retries a watch on the next poll when its receipt batch is still draining", async () => {
  vi.useFakeTimers();
  const clock = { now: () => Date.now() };
  const watch = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  const stop = startWorkerLoop({
    clock,
    elapsedClock: clock,
    log: vi.fn(),
    createJobs: () => ({
      process: vi.fn(),
      watch,
      close: vi.fn(),
      deliver: async () => {},
    }),
  });
  try {
    expect(watch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(watch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(watch).toHaveBeenCalledTimes(2);
  } finally {
    await stop?.();
    vi.useRealTimers();
  }
});
