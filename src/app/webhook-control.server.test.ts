import { expect, it } from "vitest";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { TestDestination } from "@/features/destinations/application/test-destination.use-case";
import { DrizzleDestinationRepository } from "@/features/destinations/infrastructure/drizzle-destination.repository.server";
import { DrizzleDeliveryRepository } from "@/features/relay/infrastructure/drizzle-delivery.repository.server";
import { migrateDatabase, openDatabase } from "@/shared/db/database.server";
import { deliveries, destinations, messages } from "@/shared/db/schema.server";
import { ControlledDiscordGateway } from "@/shared/discord/controlled-discord-gateway.server";
import { destinationPurpose } from "@/shared/discord/destination-purpose";
import { identifyDestinationToken } from "@/shared/discord/destination-token.server";
import { InMemoryDiscordGateway } from "@/shared/discord/in-memory-discord-gateway";
import { createSecretBox } from "@/shared/security/secret-box.server";
import { withDataDirectory } from "@/shared/testing/test-database.server";

it.each(["replace", "delete"])(
  "keeps the original webhook claimed and refuses its surviving threads after destination %s",
  async (change) => {
    await withDataDirectory(async (directory) => {
      const first = openDatabase(directory);
      const second = openDatabase(directory);
      try {
        migrateDatabase(first);
        const { db } = first;
        const oldWebhook = "100000000000000001";
        const box = createSecretBox("fake-webhook-control-secret");
        const seal = (threadId: string) =>
          box.encrypt({
            value: "fake-original-token-for-tests",
            purpose: destinationPurpose({ webhookId: oldWebhook, threadId }),
          });
        const baseDestination = {
          webhookId: oldWebhook,
          tokenEncrypted: seal(""),
          webhookName: "Studio",
          createdAt: 0,
        };
        db.insert(destinations)
          .values([
            { ...baseDestination, id: 1, name: "Studio" },
            {
              ...baseDestination,
              id: 2,
              name: "Thread",
              threadId: "100000000000000002",
              tokenEncrypted: seal("100000000000000002"),
            },
          ])
          .run();
        db.insert(messages)
          .values({ id: 1, origin: "dokploy", receivedAt: 0 })
          .run();
        db.insert(deliveries)
          .values(
            [1, 2].map((id) => ({
              messageId: 1,
              ruleKey: "default",
              destinationId: id,
              destinationName: "Studio",
              destinationWebhookId: oldWebhook,
              destinationThreadId: id === 1 ? "" : "100000000000000002",
              payload: "{}",
              status: "pending" as const,
              createdAt: 0,
            })),
          )
          .run();
        const sender = new DrizzleDeliveryRepository(db, (credential) =>
          identifyDestinationToken({ credential, decrypt: box.decrypt }),
        );
        const other = new DrizzleDeliveryRepository(second.db, (credential) =>
          identifyDestinationToken({ credential, decrypt: box.decrypt }),
        );
        const editor = new DrizzleDestinationRepository(second.db);
        const options = {
          now: 0,
          leaseMs: 60_000,
          parallel: 5,
          maxRateLimitAgeMs: 86_400_000,
        };
        const [claim] = sender.claim(options);
        expect(claim).toMatchObject({
          destinationId: 1,
          webhookId: oldWebhook,
        });
        let release = () => {};
        const request = new Promise<void>((resolve) => {
          release = resolve;
        }).then(() =>
          sender.finish({
            claim,
            now: 1,
            maxRateLimitAgeMs: options.maxRateLimitAgeMs,
            result: {
              status: "failed",
              code: "webhook_refused",
              refused: true,
            },
          }),
        );
        let otherClaims: ReturnType<typeof other.claim>;
        try {
          if (change === "delete") {
            editor.delete(1);
          } else {
            const current = editor.find(1);
            if (!current) {
              throw new Error("Missing test destination");
            }
            editor.update({
              current,
              name: current.name,
              connection: {
                ...baseDestination,
                webhookId: "100000000000000003",
                threadId: "",
                lastSentAt: 0,
              },
            });
          }
          otherClaims = other.claim(options);
        } finally {
          release();
          await request;
        }
        expect(otherClaims).toEqual([]);
        expect(editor.find(2)?.status).toBe("refused");
        expect(db.select().from(deliveries).all()).toMatchObject([
          { id: 1, status: "failed" },
          { id: 2, status: "failed", failureCode: "webhook_refused" },
        ]);
      } finally {
        second.sqlite.close();
        first.sqlite.close();
      }
    });
  },
);

it("shares queue leases, global delays and credential refusal with tests and new connections", async () => {
  await withDataDirectory(async (directory) => {
    const queueDb = openDatabase(directory);
    const testDb = openDatabase(directory);
    try {
      migrateDatabase(queueDb);
      const { db } = testDb;
      let now = 1;
      const clock = { now: () => now };
      const secrets = createSecretBox("fake-global-control-test-secret");
      const repository = new DrizzleDestinationRepository(db);
      const transport = new InMemoryDiscordGateway();
      const gateway = new ControlledDiscordGateway({
        db,
        clock,
        transport,
        identifyCredential: (credential) =>
          identifyDestinationToken({ credential, decrypt: secrets.decrypt }),
      });
      const add = new AddDestination({ repository, gateway, secrets, clock });
      const test = new TestDestination({ repository, gateway, secrets, clock });
      const webhookId = "100000000000000001";
      const address = `https://discord.com/api/webhooks/${webhookId}/fake-token-for-tests`;
      await add.execute({ name: "Studio", address });
      await add.execute({
        name: "Discussion",
        address: `${address}?thread_id=100000000000000002`,
      });
      db.insert(messages)
        .values({ id: 1, origin: "dokploy", receivedAt: 0 })
        .run();
      db.insert(deliveries)
        .values({
          messageId: 1,
          ruleKey: "default",
          destinationId: 1,
          destinationName: "Studio",
          destinationWebhookId: webhookId,
          destinationThreadId: "",
          payload: "{}",
          status: "pending",
          createdAt: 0,
        })
        .run();
      const queue = new DrizzleDeliveryRepository(queueDb.db, (credential) =>
        identifyDestinationToken({ credential, decrypt: secrets.decrypt }),
      );
      const options = {
        now,
        leaseMs: 60_000,
        parallel: 5,
        maxRateLimitAgeMs: 86_400_000,
      };
      const [claim] = queue.claim(options);
      expect(claim).toBeDefined();
      const busy = await test
        .execute({ id: 2 })
        .catch((error: unknown) => error);
      const afterBusy = transport.sent.length;
      queue.finish({
        claim,
        now,
        maxRateLimitAgeMs: options.maxRateLimitAgeMs,
        result: {
          status: "retry",
          code: "discord_unavailable",
          nextAttemptAt: now,
        },
      });
      transport.sendResult = {
        status: "rate_limited",
        retryAfterMs: 1_000,
        global: true,
      };
      await test.execute({ id: 2 });
      const unregistered =
        "https://discord.com/api/webhooks/100000000000000003/fake-token-for-tests";
      const blocked = await add
        .execute({ name: "Nouveau", address: unregistered })
        .catch((error: unknown) => error);
      const afterGlobalPause = transport.sent.length;
      expect(transport.inspected).toHaveLength(2);
      const duringGlobalPause = queue.claim(options);
      for (const leaked of duringGlobalPause) {
        queue.finish({
          claim: leaked,
          now,
          maxRateLimitAgeMs: options.maxRateLimitAgeMs,
          result: {
            status: "retry",
            code: "discord_unavailable",
            nextAttemptAt: now,
          },
        });
      }
      now = 1_001;
      transport.sendResult = { status: "refused", code: "webhook_refused" };
      await test.execute({ id: 2 });
      const refused = await test
        .execute({ id: 1 })
        .catch((error: unknown) => error);
      expect(busy).toMatchObject({ status: "failed", code: "rate_limited" });
      expect(afterBusy).toBe(2);
      expect(blocked).toMatchObject({ code: "rate_limited" });
      expect(afterGlobalPause).toBe(3);
      expect(duringGlobalPause).toEqual([]);
      expect(refused).toMatchObject({ code: "webhook_refused" });
      expect(transport.sent).toHaveLength(4);
      expect(repository.find(1)?.status).toBe("refused");
    } finally {
      testDb.sqlite.close();
      queueDb.sqlite.close();
    }
  });
});
