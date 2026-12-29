import { expect, it } from "vitest";
import { DrizzleAuthRepository } from "@/features/auth/infrastructure/drizzle-auth.repository.server";
import { loginAttempts, sessions } from "@/shared/db/schema.server";
import { hashToken } from "@/shared/providers/random.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";

it("persists throttle reservations, purges expired sessions and rejects a stale login after rotation", async () => {
  await withTestDatabase(({ db }) => {
    const repository = new DrizzleAuthRepository(db);
    const passwordHash = "fake-stored-password-digest";
    const clientKey = hashToken("192.0.2.43");
    repository.initialize({
      passwordHash,
      intakeSecretEncrypted: "encrypted",
      intakeSecretHash: "digest",
      watchSince: 1,
    });
    const first = repository.reserveLogin({ clientKey, now: 10 });
    const second = repository.reserveLogin({ clientKey, now: 11 });
    if ("minutes" in first || "minutes" in second) {
      throw new TypeError("Unexpected throttle");
    }
    const tokenHash = hashToken("fake-new-session-token");
    const session = { tokenHash, createdAt: 11, expiresAt: 30 };
    db.insert(sessions)
      .values({ tokenHash: "fake-expired-digest", createdAt: 1, expiresAt: 11 })
      .run();
    expect(
      repository.completeLogin({ id: first.id, passwordHash, session }),
    ).toBe(true);
    expect(db.select().from(sessions).all()).toEqual([session]);
    expect(db.select().from(loginAttempts).all()).toEqual([
      { id: second.id, clientKey, attemptedAt: 11 },
    ]);
    expect(
      repository.rotatePassword({
        previousHash: passwordHash,
        passwordHash: "changed-fake-password-digest",
      }),
    ).toBe(true);
    expect(
      repository.completeLogin({ id: second.id, passwordHash, session }),
    ).toBe(false);
    expect(repository.findSession(tokenHash)).toBeNull();
  });
});
