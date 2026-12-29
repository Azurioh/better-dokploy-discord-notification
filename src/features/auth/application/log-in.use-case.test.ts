import { expect, it } from "vitest";
import {
  LogIn,
  SESSION_SECONDS,
} from "@/features/auth/application/log-in.use-case";
import { InMemoryAuthRepository } from "@/features/auth/infrastructure/in-memory-auth.repository";
import { hashToken, randomToken } from "@/shared/providers/random.server";

const PASSWORD = "fake-owner-password";

function setup() {
  const repository = new InMemoryAuthRepository(hashToken(PASSWORD));
  const now = 100;
  let verifications = 0;
  const login = new LogIn({
    repository,
    clock: { now: () => now },
    tokens: { create: randomToken, digest: hashToken },
    hasher: {
      hash: async (password) => hashToken(password),
      verify: async ({ password, hash }) => {
        verifications++;
        return hash === hashToken(password);
      },
    },
  });
  return {
    repository,
    login,
    now,
    get verifications() {
      return verifications;
    },
  };
}

it("reserves each attempt before verification and leaves established sessions active", async () => {
  const fixture = setup();
  const token = await fixture.login.execute({
    password: PASSWORD,
    client: "test-client",
  });
  const invalid = { password: "fake-wrong-password", client: "test-client" };
  const failed = await Promise.allSettled(
    Array.from({ length: 6 }, () => fixture.login.execute(invalid)),
  );
  expect(failed).toEqual([
    ...Array.from({ length: 5 }, () => ({
      status: "rejected",
      reason: expect.objectContaining({ code: "auth_wrong_password" }),
    })),
    {
      status: "rejected",
      reason: expect.objectContaining({
        code: "auth_throttled",
        context: { minutes: 15 },
      }),
    },
  ]);
  expect(fixture.verifications).toBe(6);
  expect(fixture.repository.findSession(hashToken(token))).toMatchObject({
    createdAt: fixture.now,
    expiresAt: fixture.now + SESSION_SECONDS * 1000,
  });
  expect(fixture.repository.findSession(token)).toBeNull();
});

it("issues a fresh token and removes the previous session when provided", async () => {
  const { login, repository } = setup();
  const credentials = { password: PASSWORD, client: "test-client" };
  const previousToken = await login.execute(credentials);
  const nextToken = await login.execute({ ...credentials, previousToken });
  expect(nextToken).not.toBe(previousToken);
  expect(repository.findSession(hashToken(previousToken))).toBeNull();
  expect(repository.findSession(hashToken(nextToken))).not.toBeNull();
});
