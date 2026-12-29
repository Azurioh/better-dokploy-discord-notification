import { expect, it } from "vitest";
import { CheckSession } from "@/features/auth/application/check-session.use-case";
import { LogOut } from "@/features/auth/application/log-out.use-case";
import { InMemoryAuthRepository } from "@/features/auth/infrastructure/in-memory-auth.repository";
import { hashToken, randomToken } from "@/shared/providers/random.server";

it("checks expiration and rejects revoked or unknown session tokens", () => {
  const repository = new InMemoryAuthRepository("fake-password-digest");
  const token = randomToken();
  const tokens = { create: randomToken, digest: hashToken };
  let now = 1;
  const checkSession = new CheckSession({
    repository,
    tokens,
    clock: { now: () => now },
  });
  const reservation = repository.reserveLogin({
    clientKey: "test-client",
    now,
  });
  if ("minutes" in reservation) {
    throw new TypeError("Unexpected throttle");
  }
  repository.completeLogin({
    id: reservation.id,
    passwordHash: reservation.passwordHash,
    session: { tokenHash: hashToken(token), createdAt: now, expiresAt: 2 },
  });
  expect(checkSession.execute(token)).toBe(true);
  expect(checkSession.execute(undefined)).toBe(false);
  expect(checkSession.execute(randomToken())).toBe(false);
  now = 2;
  expect(checkSession.execute(token)).toBe(false);
  new LogOut({ repository, tokens }).execute(token);
  expect(repository.findSession(hashToken(token))).toBeNull();
});
