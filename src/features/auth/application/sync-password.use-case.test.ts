import { expect, it } from "vitest";
import { LogIn } from "@/features/auth/application/log-in.use-case";
import { SyncPassword } from "@/features/auth/application/sync-password.use-case";
import { InMemoryAuthRepository } from "@/features/auth/infrastructure/in-memory-auth.repository";
import { hashToken, randomToken } from "@/shared/providers/random.server";

it("replaces a changed password and revokes existing sessions", async () => {
  const password = "fake-owner-password";
  const replacement = "updated-fake-password";
  const repository = new InMemoryAuthRepository(hashToken(password));
  const hasher = {
    hash: async (value: string) => hashToken(value),
    verify: async (value: { password: string; hash: string }) =>
      value.hash === hashToken(value.password),
  };
  const login = new LogIn({
    repository,
    hasher,
    tokens: { create: randomToken, digest: hashToken },
    clock: { now: () => 1 },
  });
  const token = await login.execute({ password, client: "test-client" });
  const update = new SyncPassword({ repository, hasher });
  await update.execute(password);
  expect(repository.findSession(hashToken(token))).not.toBeNull();
  await update.execute(replacement);
  expect(repository.findPasswordHash()).toBe(hashToken(replacement));
  expect(repository.findSession(hashToken(token))).toBeNull();
});
