import { expect, it } from "vitest";
import {
  hasFreshHeartbeat,
  reserveWorker,
} from "@/shared/worker/heartbeat.server";

it("shares the worker slot and only reports an active, fresh timestamp", () => {
  const worker = reserveWorker();
  try {
    expect(worker).not.toBeNull();
    expect(reserveWorker()).toBeNull();
    expect(hasFreshHeartbeat(10)).toBe(false);
    worker?.tick(10);
    expect(hasFreshHeartbeat(60_010)).toBe(true);
    expect(hasFreshHeartbeat(60_011)).toBe(false);
    worker?.deactivate();
    expect(hasFreshHeartbeat(20)).toBe(false);
    expect(reserveWorker()).toBeNull();
  } finally {
    worker?.release();
  }
  expect(hasFreshHeartbeat(20)).toBe(false);
});
