import { expect, it } from "vitest";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { DrizzleDestinationRepository } from "@/features/destinations/infrastructure/drizzle-destination.repository.server";
import {
  destinations,
  relayState,
  ruleDestinations,
  rules,
} from "@/shared/db/schema.server";
import { destinationPurpose } from "@/shared/discord/destination-purpose";
import { InMemoryDiscordGateway } from "@/shared/discord/in-memory-discord-gateway";
import { createSecretBox } from "@/shared/security/secret-box.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";

const webhookId = "100000000000000001";
const token = "fake-token-for-tests";

it("stores only the sealed credential and preserves referenced destinations", async () => {
  await withTestDatabase(async ({ db }) => {
    const repository = new DrizzleDestinationRepository(db);
    const secrets = createSecretBox("fake-destination-test-secret");
    const add = new AddDestination({
      repository,
      gateway: new InMemoryDiscordGateway(),
      secrets,
      clock: { now: () => 1 },
    });
    await add.execute({
      name: "#alertes",
      address: `https://discord.com/api/webhooks/${webhookId}/${token}`,
    });
    const row = db.select().from(destinations).get();
    expect(row).toBeDefined();
    if (!row) {
      return;
    }
    expect(JSON.stringify(row)).not.toContain(token);
    expect(
      secrets.decrypt({
        value: row.tokenEncrypted,
        purpose: destinationPurpose(row),
      }),
    ).toBe(token);
    db.insert(relayState)
      .values({
        id: 1,
        defaultDestinationId: row.id,
        intakeSecretHash: "fake-hash",
        intakeSecretEncrypted: "fake-ciphertext",
        passwordHash: "fake-password-hash",
        watchSince: 1,
      })
      .run();
    const rule = db
      .insert(rules)
      .values({
        name: "Sauvegardes",
        active: true,
        events: "[]",
        conditions: "[]",
        mentionHere: false,
        mentionEveryone: false,
        contentTemplate: "",
        titleTemplate: "",
        keepDetails: true,
        createdAt: 1,
        updatedAt: 1,
      })
      .returning({ id: rules.id })
      .get();
    db.insert(ruleDestinations)
      .values({ ruleId: rule.id, destinationId: row.id })
      .run();
    expect(repository.list()).toEqual([
      {
        id: row.id,
        name: "#alertes",
        webhookName: "Studio",
        status: "ok",
        lastSentAt: 1,
        ruleCount: 1,
      },
    ]);
    expect(() => repository.delete(row.id)).toThrow(
      expect.objectContaining({
        code: "destination_in_use",
        context: { rules: "Sauvegardes", defaultDestination: true },
      }),
    );
    expect(
      repository.finishTest({ claimed: row, state: { status: "refused" } }),
    ).toBe(true);
    expect(
      repository.finishTest({
        claimed: { ...row, tokenEncrypted: "stale-ciphertext" },
        state: { status: "ok" },
      }),
    ).toBe(false);
  });
});
