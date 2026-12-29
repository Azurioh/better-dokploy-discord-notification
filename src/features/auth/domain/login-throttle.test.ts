import { expect, it } from "vitest";
import {
  LOGIN_WINDOW_MS,
  loginWaitMinutes,
} from "@/features/auth/domain/login-throttle";

it("permits four failures, delays the sixth try and lets the window expire", () => {
  const clientKey = "test-client";
  const attempts = Array.from({ length: 5 }, () => ({
    clientKey,
    attemptedAt: 0,
  }));
  expect(
    loginWaitMinutes({ attempts: attempts.slice(1), clientKey, now: 1 }),
  ).toBe(0);
  expect(loginWaitMinutes({ attempts, clientKey, now: 1 })).toBe(15);
  expect(
    loginWaitMinutes({ attempts, clientKey, now: LOGIN_WINDOW_MS - 1 }),
  ).toBe(1);
  expect(loginWaitMinutes({ attempts, clientKey, now: LOGIN_WINDOW_MS })).toBe(
    0,
  );
});

it("limits all clients together and waits until both limits clear", () => {
  const clientKey = "test-client";
  const attempts = Array.from({ length: 100 }, (_, index) => ({
    clientKey: String(index),
    attemptedAt: 0,
  }));
  expect(loginWaitMinutes({ attempts, clientKey, now: 1 })).toBe(15);
  for (let count = 0; count < 5; count++) {
    attempts.push({ clientKey, attemptedAt: 60_000 });
  }
  expect(loginWaitMinutes({ attempts, clientKey, now: LOGIN_WINDOW_MS })).toBe(
    1,
  );
});
