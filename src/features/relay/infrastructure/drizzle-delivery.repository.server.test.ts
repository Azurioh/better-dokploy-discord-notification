import { expect, it } from "vitest";
import { DrizzleDeliveryRepository } from "@/features/relay/infrastructure/drizzle-delivery.repository.server";
import { deliveries, destinations, messages } from "@/shared/db/schema.server";
import { withTestDatabase } from "@/shared/testing/test-database.server";

it("claims one delivery across threads and expires a lease without making it eligible again", async () => {
  await withTestDatabase(({ db }) => {
    db.insert(destinations)
      .values([
        {
          id: 11,
          name: "First",
          threadId: "",
          webhookId: "100000000000000001",
          tokenEncrypted: "sealed",
          webhookName: "First",
          createdAt: 0,
        },
        {
          id: 12,
          name: "Thread",
          threadId: "100000000000000002",
          webhookId: "100000000000000001",
          tokenEncrypted: "sealed",
          webhookName: "First",
          createdAt: 0,
        },
      ])
      .run();
    const message = db
      .insert(messages)
      .values({ origin: "dokploy", receivedAt: 0 })
      .returning()
      .get();
    db.insert(deliveries)
      .values([
        {
          messageId: message.id,
          ruleKey: "default",
          destinationId: 11,
          destinationName: "First",
          destinationWebhookId: "100000000000000001",
          destinationThreadId: "",
          payload: "{}",
          status: "pending",
          createdAt: 0,
        },
        {
          messageId: message.id,
          ruleKey: "default",
          destinationId: 12,
          destinationName: "Thread",
          destinationWebhookId: "100000000000000001",
          destinationThreadId: "100000000000000002",
          payload: "{}",
          status: "pending",
          createdAt: 0,
        },
      ])
      .run();
    const repository = new DrizzleDeliveryRepository(
      db,
      ({ tokenEncrypted }) => tokenEncrypted,
    );
    const options = {
      now: 0,
      leaseMs: 60_000,
      parallel: 5,
      maxRateLimitAgeMs: 86_400_000,
    };
    const [claim] = repository.claim(options);
    expect(claim).toMatchObject({
      id: 1,
      destinationId: 11,
      leaseUntil: 60_000,
    });
    expect(repository.claim(options)).toEqual([]);
    expect(repository.claim({ ...options, now: 60_000 })).toMatchObject([
      { id: 2, destinationId: 12 },
    ]);
    expect(db.select().from(deliveries).all()).toMatchObject([
      { id: 1, status: "failed", failureCode: "uncertain", failedAt: 60_000 },
      { id: 2, status: "sending" },
    ]);
  });
});

it("timestamps terminal results and waiting deliveries, then clears the timestamp on resend", async () => {
  await withTestDatabase(({ db }) => {
    db.insert(destinations)
      .values([
        {
          id: 1,
          name: "Studio",
          webhookId: "100000000000000001",
          tokenEncrypted: "sealed",
          webhookName: "Studio",
          createdAt: 0,
        },
        {
          id: 2,
          name: "Refused",
          webhookId: "100000000000000002",
          tokenEncrypted: "sealed",
          webhookName: "Refused",
          createdAt: 0,
          status: "refused",
        },
      ])
      .run();
    db.insert(messages)
      .values({ id: 1, origin: "dokploy", receivedAt: 0 })
      .run();
    const base = {
      messageId: 1,
      destinationName: "Studio",
      destinationWebhookId: "100000000000000001",
      destinationThreadId: "",
      payload: "{}",
      status: "pending",
      createdAt: 0,
    } as const;
    db.insert(deliveries)
      .values([
        { ...base, ruleKey: "active", destinationId: 1 },
        { ...base, ruleKey: "waiting", destinationId: 1 },
        { ...base, ruleKey: "deleted" },
        {
          ...base,
          ruleKey: "already-refused",
          destinationId: 2,
          destinationWebhookId: "100000000000000002",
        },
        {
          ...base,
          ruleKey: "expired",
          destinationId: 1,
          failureCode: "rate_limited",
        },
      ])
      .run();
    const repository = new DrizzleDeliveryRepository(
      db,
      ({ tokenEncrypted }) => tokenEncrypted,
    );
    const [claim] = repository.claim({
      now: 100,
      leaseMs: 200,
      parallel: 5,
      maxRateLimitAgeMs: 100,
    });
    repository.finish({
      claim,
      now: 110,
      maxRateLimitAgeMs: 100,
      result: {
        status: "failed",
        code: "webhook_refused",
        refused: true,
        countAttempt: true,
      },
    });
    expect(db.select().from(deliveries).all()).toMatchObject([
      { failureCode: "webhook_refused", failedAt: 110 },
      { failureCode: "webhook_refused", failedAt: 110 },
      { failureCode: "destination_deleted", failedAt: 100 },
      { failureCode: "webhook_refused", failedAt: 100 },
      { failureCode: "expired", failedAt: 100 },
    ]);

    db.update(destinations).set({ status: "ok" }).run();
    repository.resend({ id: 1, now: 120 });
    expect(() => repository.resend({ id: 1, now: 120 })).toThrow();
    expect(db.select().from(deliveries).get()).toMatchObject({
      status: "pending",
      failedAt: 110,
      nextAttemptAt: 120,
    });
    const [retry] = repository.claim({
      now: 120,
      leaseMs: 200,
      parallel: 5,
      maxRateLimitAgeMs: 100,
    });
    repository.finish({
      claim: retry,
      now: 130,
      maxRateLimitAgeMs: 100,
      result: {
        status: "failed",
        code: "discord_unavailable",
        refused: false,
        countAttempt: true,
      },
    });
    expect(db.select().from(deliveries).get()).toMatchObject({
      status: "failed",
      failedAt: 130,
    });
  });
});
