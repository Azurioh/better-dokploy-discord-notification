import { expect, it } from "vitest";
import { retryDelay } from "@/features/relay/domain/retry-policy";

it("bounds jitter on each of five retry delays", () => {
  for (const [previousAttempts, delay] of [
    5_000, 30_000, 120_000, 600_000, 1_800_000,
  ].entries()) {
    expect(retryDelay({ previousAttempts, random: 0 })).toBe(delay);
    expect(retryDelay({ previousAttempts, random: 1 })).toBe(
      Math.round(delay * 1.1),
    );
  }
  expect(retryDelay({ previousAttempts: 5, random: 0 })).toBeNull();
});
