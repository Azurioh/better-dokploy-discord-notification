import { expect, it } from "vitest";
import { DrizzleMessageRepository } from "@/features/relay/infrastructure/drizzle-message.repository.server";
import { environments, messages } from "@/shared/db/schema.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";

it("rolls back processing side effects if a transaction fails before completion", async () => {
  await withTestDatabase(({ db }) => {
    db.insert(messages).values({ origin: "dokploy", receivedAt: 0 }).run();
    const repository = new DrizzleMessageRepository({
      db,
      toDate: (timestamp) => new Date(timestamp),
    });
    expect(() =>
      repository.processNext((_message, transaction) => {
        transaction.saveEnvironment({
          id: "env",
          name: "production",
          project: null,
          now: 1,
        });
        throw new TypeError("processing failed");
      }),
    ).toThrow("processing failed");
    expect(db.select().from(environments).all()).toEqual([]);
    expect(db.select().from(messages).get()?.processedAt).toBeNull();
  });
});
