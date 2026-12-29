import { expect, it } from "vitest";
import { DrizzleIntakeRepository } from "@/features/intake/infrastructure/drizzle-intake.repository.server";
import { messages, relayState } from "@/shared/db/schema.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";

const INITIAL = { hash: "fake-old-hash", encrypted: "fake-old-ciphertext" };
const REPLACEMENT = { hash: "fake-new-hash", encrypted: "fake-new-ciphertext" };
const TEST_MESSAGE = { rawBody: "payload\n", receivedAt: 123, isTest: true };

it("stores the raw body and test timestamp, then replaces both credential parts", async () => {
  await withTestDatabase(({ db }) => {
    db.insert(relayState)
      .values({
        id: 1,
        intakeSecretHash: INITIAL.hash,
        intakeSecretEncrypted: INITIAL.encrypted,
        passwordHash: "fake-password-hash",
        watchSince: 0,
      })
      .run();
    const repository = new DrizzleIntakeRepository(db);
    const delivery = {
      message: TEST_MESSAGE,
      acceptsHash: (hash: string) => hash === INITIAL.hash,
    };
    expect(repository.store(delivery)).toBe(true);
    expect(db.select().from(messages).all()).toMatchObject([
      {
        origin: "dokploy",
        processedAt: null,
        rawBody: TEST_MESSAGE.rawBody,
        receivedAt: TEST_MESSAGE.receivedAt,
      },
    ]);
    expect(repository.getConnection()).toEqual({
      encrypted: INITIAL.encrypted,
      lastTestAt: 123,
    });
    repository.replace(REPLACEMENT);
    expect(repository.getHash()).toBe(REPLACEMENT.hash);
    expect(repository.getConnection()).toEqual({
      encrypted: REPLACEMENT.encrypted,
      lastTestAt: null,
    });
    expect(repository.store(delivery)).toBe(false);
    expect(db.select().from(messages).all()).toHaveLength(1);
  });
});

it("rolls back the insert if the test timestamp cannot be recorded", async () => {
  await withTestDatabase(({ db, sqlite }) => {
    db.insert(relayState)
      .values({
        id: 1,
        intakeSecretHash: INITIAL.hash,
        intakeSecretEncrypted: INITIAL.encrypted,
        passwordHash: "fake-password-hash",
        watchSince: 0,
      })
      .run();
    sqlite.exec(`CREATE TEMP TRIGGER fail_test_timestamp BEFORE UPDATE OF last_test_at ON relay_state
      BEGIN SELECT RAISE(ABORT, 'test write failed'); END`);
    const repository = new DrizzleIntakeRepository(db);
    expect(() =>
      repository.store({ message: TEST_MESSAGE, acceptsHash: () => true }),
    ).toThrow();
    expect(db.select().from(messages).all()).toEqual([]);
    expect(repository.getConnection().lastTestAt).toBeNull();
  });
});
