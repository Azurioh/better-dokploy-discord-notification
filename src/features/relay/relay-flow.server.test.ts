import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { DeliverDue } from "@/features/relay/application/deliver-due.use-case";
import { ProcessMessages } from "@/features/relay/application/process-messages.use-case";
import { ResendDelivery } from "@/features/relay/application/resend-delivery.use-case";
import { WatchLateBackups } from "@/features/relay/application/watch-late-backups.use-case";
import { parseDokployMessage } from "@/features/relay/domain/parse-dokploy-message";
import { DrizzleDeliveryRepository } from "@/features/relay/infrastructure/drizzle-delivery.repository.server";
import { DrizzleMessageRepository } from "@/features/relay/infrastructure/drizzle-message.repository.server";
import {
  migrateDatabase,
  openDatabase,
  type RelayDatabase,
} from "@/shared/db/database.server";
import {
  deliveries,
  destinations,
  messages,
  people,
  relayState,
  ruleDestinations,
  rulePeople,
  rules,
} from "@/shared/db/schema.server";
import { buildDefaultMessage } from "@/shared/discord/build-message";
import { deliveryRecipientConfirmation } from "@/shared/discord/delivery-recipient.server";
import type { SendResult } from "@/shared/discord/discord-gateway";
import { InMemoryDiscordGateway } from "@/shared/discord/in-memory-discord-gateway";
import type { Rule } from "@/shared/domain/rule";
import { DOKPLOY_PAYLOADS } from "@/shared/testing/dokploy-payloads";
import { withDataDirectory } from "@/shared/testing/test-database.server";
import { wrappedWebhookAddresses } from "@/shared/testing/wrapped-webhook-addresses";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-29T13:32:00Z");
const TIME_ZONE = "Europe/Paris";
const FIRST = "100000000000000001";
const SECOND = "100000000000000002";
const THIRD = "100000000000000003";
const THREAD = "100000000000000004";
const TOKEN = "fake-token-for-tests";
const SENT = {
  status: "sent",
  discordMessageId: "100000000000000010",
  resumeAfterMs: null,
} satisfies SendResult;
const BASE_RULE: Rule = {
  name: "Deploys",
  active: true,
  events: ["deployment_success"],
  conditions: [],
  destinationIds: ["1"],
  personIds: [],
  mentionHere: false,
  mentionEveryone: false,
  contentTemplate: "",
  titleTemplate: "",
  keepDetails: true,
};

class ScriptedGateway extends InMemoryDiscordGateway {
  readonly results = new Map<string, SendResult[]>();
  readonly attempts: string[] = [];
  hold: Promise<void> | null = null;

  override async send(
    params: Parameters<InMemoryDiscordGateway["send"]>[0],
  ): Promise<SendResult> {
    this.attempts.push(params.address.webhookId);
    await super.send(params);
    await this.hold;
    return this.results.get(params.address.webhookId)?.shift() ?? SENT;
  }
}

function registerDestination(input: {
  db: RelayDatabase["db"];
  id: number;
  webhookId: string;
  threadId?: string;
}): void {
  const { db, id, webhookId, threadId } = input;
  db.insert(destinations)
    .values({
      id,
      name: `Channel ${id}`,
      webhookId,
      threadId,
      tokenEncrypted: `test-sealed-${id}`,
      webhookName: "Channel",
      createdAt: NOW,
    })
    .run();
}

function initialize(db: RelayDatabase["db"]): void {
  db.insert(relayState)
    .values({
      id: 1,
      intakeSecretEncrypted: "test-sealed",
      intakeSecretHash: "fixture",
      passwordHash: "fixture",
      defaultDestinationId: 1,
      watchSince: NOW,
      lastTickAt: NOW,
    })
    .run();
}

function enqueue(input: {
  db: RelayDatabase["db"];
  rawBody: string;
  receivedAt?: number;
}): number {
  return input.db
    .insert(messages)
    .values({
      origin: "dokploy",
      rawBody: input.rawBody,
      receivedAt: input.receivedAt ?? NOW,
    })
    .returning({ id: messages.id })
    .get().id;
}

function readDeliveries(db: RelayDatabase["db"]) {
  return db.select().from(deliveries).orderBy(asc(deliveries.id)).all();
}

function insertRule(input: { db: RelayDatabase["db"]; rule: Rule }): number {
  const { db, rule } = input;
  const { destinationIds, personIds, events, conditions, ...fields } = rule;
  const { id } = db
    .insert(rules)
    .values({
      ...fields,
      events: JSON.stringify(events),
      conditions: JSON.stringify(conditions),
      createdAt: NOW,
      updatedAt: NOW,
    })
    .returning({ id: rules.id })
    .get();
  for (const destinationId of destinationIds) {
    db.insert(ruleDestinations)
      .values({ ruleId: id, destinationId: Number(destinationId) })
      .run();
  }
  for (const personId of personIds) {
    db.insert(rulePeople)
      .values({ ruleId: id, personId: Number(personId) })
      .run();
  }
  return id;
}

function toDate(timestamp: number): Date {
  return new Date(timestamp);
}

function useCases(input: {
  db: RelayDatabase["db"];
  gateway: ScriptedGateway;
  now: () => number;
}) {
  const { db, gateway, now } = input;
  const clock = { now };
  const repository = new DrizzleMessageRepository({ db, toDate });
  const deliveryRepository = new DrizzleDeliveryRepository(db, () => TOKEN);
  const dependencies = { repository, clock, timeZone: TIME_ZONE, toDate };
  const deliver = new DeliverDue({
    repository: deliveryRepository,
    gateway,
    clock,
    random: () => 0,
    openAddress: ({ webhookId, threadId }) => ({
      webhookId,
      threadId: threadId || null,
      token: TOKEN,
    }),
  });
  return {
    processor: new ProcessMessages(dependencies),
    late: new WatchLateBackups(dependencies),
    deliveries: deliveryRepository,
    deliver: () => deliver.execute(() => true),
    resend: new ResendDelivery({ repository: deliveryRepository, clock }),
  };
}

async function withRelay(
  run: (fixture: {
    db: RelayDatabase["db"];
    gateway: ScriptedGateway;
    directory: string;
    relay: ReturnType<typeof useCases>;
    time: { now: number };
  }) => Promise<void>,
): Promise<void> {
  await withDataDirectory(async (directory) => {
    const database = openDatabase(directory);
    try {
      migrateDatabase(database);
      const { db } = database;
      registerDestination({ db, id: 1, webhookId: FIRST });
      initialize(db);
      const time = { now: NOW };
      const gateway = new ScriptedGateway();
      const relay = useCases({ db, gateway, now: () => time.now });
      await run({ db, gateway, directory, relay, time });
    } finally {
      database.sqlite.close();
    }
  });
}

describe("relay flow through SQLite", () => {
  it.each(Object.entries(DOKPLOY_PAYLOADS))(
    "delivers the expected payload for %s",
    async (kind, fixture) => {
      await withRelay(async ({ db, gateway, relay }) => {
        const rawBody = JSON.stringify(fixture);
        enqueue({ db, rawBody });
        relay.processor.execute();
        await relay.deliver();
        expect(db.select().from(messages).get()).toMatchObject({
          kind,
          processedAt: NOW,
        });
        if (kind === "test") {
          expect(gateway.sent).toEqual([]);
          expect(readDeliveries(db)).toEqual([]);
          return;
        }
        expect(gateway.sent).toHaveLength(1);
        const [request] = gateway.sent;
        expect(request?.message).toMatchSnapshot();
        const [delivery] = readDeliveries(db);
        expect(delivery).toMatchObject({
          status: "sent",
          sentAt: NOW,
          payload: JSON.stringify(request?.message),
        });
        expect(delivery?.payload).not.toContain(TOKEN);
      });
    },
  );

  it("freezes a masked failed-deployment payload for every webhook ID and token wrap", async () => {
    await withRelay(async ({ db, relay }) => {
      const fixture = DOKPLOY_PAYLOADS.deployment_failure.embeds[0];
      const wrapped = wrappedWebhookAddresses();
      for (const address of wrapped) {
        const fields = fixture.fields.map((field) =>
          field.name.endsWith("Error Message")
            ? { ...field, value: address }
            : field,
        );
        enqueue({
          db,
          rawBody: JSON.stringify({ embeds: [{ ...fixture, fields }] }),
        });
      }
      relay.processor.execute();
      expect(readDeliveries(db)).toHaveLength(wrapped.length);
      for (const [index, delivery] of readDeliveries(db).entries()) {
        expect(JSON.parse(delivery.payload), `Split ${index}`).toMatchObject({
          embeds: [{ description: "```\n••••••••\n```" }],
        });
      }
    });
  });

  it("uses both matching rules, freezes payloads and learns an environment from a success", async () => {
    await withRelay(async ({ db, gateway, relay }) => {
      registerDestination({ db, id: 2, webhookId: SECOND });
      const first = insertRule({
        db,
        rule: { ...BASE_RULE, destinationIds: ["2"], contentTemplate: "first" },
      });
      const { id: personId } = db
        .insert(people)
        .values({
          name: "On call",
          discordId: THREAD,
          kind: "user",
          createdAt: NOW,
        })
        .returning({ id: people.id })
        .get();
      insertRule({
        db,
        rule: {
          ...BASE_RULE,
          destinationIds: ["2"],
          contentTemplate: "second",
          personIds: [String(personId)],
        },
      });
      insertRule({
        db,
        rule: {
          ...BASE_RULE,
          events: ["deployment_failure"],
          destinationIds: ["2"],
          conditions: [
            { field: "environment", operator: "is", value: "production" },
          ],
          contentTemplate: "production",
        },
      });
      const failure = JSON.stringify(DOKPLOY_PAYLOADS.deployment_failure);
      const early = enqueue({ db, rawBody: failure });
      enqueue({ db, rawBody: "{" });
      enqueue({
        db,
        rawBody: JSON.stringify(DOKPLOY_PAYLOADS.deployment_success),
      });
      const later = enqueue({ db, rawBody: failure });
      relay.processor.execute();
      db.update(rules)
        .set({ contentTemplate: "changed" })
        .where(eq(rules.id, first))
        .run();
      for (let tick = 0; tick < 4; tick++) {
        await relay.deliver();
      }
      expect(
        db.select().from(messages).where(eq(messages.id, early)).get()
          ?.environmentName,
      ).toBeNull();
      expect(
        db.select().from(messages).where(eq(messages.id, later)).get()
          ?.environmentName,
      ).toBe("production");
      expect(
        readDeliveries(db).map(({ destinationId }) => destinationId),
      ).toEqual([1, 1, 2, 2, 2]);
      expect(gateway.sent.map(({ message }) => message.content).sort()).toEqual(
        ["", "", `<@${THREAD}> second`, "first", "production"],
      );
      expect(
        gateway.sent.find(({ message }) => message.content.includes("second"))
          ?.message.allowed_mentions,
      ).toEqual({ users: [THREAD], roles: [], parse: [] });
    });
  });

  it("shares claims, resumes pending work, and quarantines an interrupted send", async () => {
    await withRelay(async ({ db, gateway, directory, relay, time }) => {
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.dokploy_restart);
      for (let index = 0; index < 3; index++) {
        enqueue({ db, rawBody });
      }
      relay.processor.execute();
      const other = openDatabase(directory);
      try {
        const secondWorker = useCases({
          db: other.db,
          gateway,
          now: () => time.now,
        });
        secondWorker.processor.execute();
        await Promise.all([relay.deliver(), secondWorker.deliver()]);
        expect(gateway.attempts).toEqual([FIRST]);
        const [claim] = relay.deliveries.claim({
          now: NOW,
          leaseMs: 60_000,
          parallel: 5,
          maxRateLimitAgeMs: 24 * HOUR,
        });
        expect(claim?.id).toBe(2);
        // Discord accepted the request before the crashed worker could record the response.
        expect(claim).toBeDefined();
        await gateway.send({
          address: { webhookId: FIRST, threadId: null, token: TOKEN },
          message: buildDefaultMessage({
            event: parseDokployMessage({ rawBody, receivedAt: toDate(NOW) }),
            timeZone: TIME_ZONE,
          }),
        });
        expect(readDeliveries(db).map(({ status }) => status)).toEqual([
          "sent",
          "sending",
          "pending",
        ]);
      } finally {
        other.sqlite.close();
      }
      const restarted = openDatabase(directory);
      try {
        const newWorker = useCases({
          db: restarted.db,
          gateway,
          now: () => time.now,
        });
        await newWorker.deliver();
        expect(gateway.attempts).toHaveLength(2);
        time.now += 60_000;
        await newWorker.deliver();
        await newWorker.deliver();
        expect(gateway.attempts).toHaveLength(3);
        expect(readDeliveries(db)).toMatchObject([
          { status: "sent" },
          { status: "failed", failureCode: "uncertain" },
          { status: "sent" },
        ]);
      } finally {
        restarted.sqlite.close();
      }
    });
  });

  it("shares 429 and success holds and stops after the rate limit expires", async () => {
    await withRelay(async ({ db, gateway, relay, time }) => {
      registerDestination({ db, id: 2, webhookId: FIRST, threadId: THREAD });
      registerDestination({ db, id: 3, webhookId: SECOND });
      registerDestination({ db, id: 4, webhookId: THIRD });
      insertRule({
        db,
        rule: { ...BASE_RULE, destinationIds: ["1", "2", "3", "4"] },
      });
      gateway.results.set(FIRST, [
        { status: "rate_limited", retryAfterMs: 5_000, global: false },
        { ...SENT, resumeAfterMs: 2_000 },
        { status: "rate_limited", retryAfterMs: 25 * HOUR, global: false },
      ]);
      gateway.results.set(SECOND, [
        { status: "rate_limited", retryAfterMs: 3_000, global: true },
      ]);
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.deployment_success);
      enqueue({ db, rawBody });
      enqueue({ db, rawBody });
      relay.processor.execute();
      await relay.deliver();
      expect(gateway.attempts).toEqual([FIRST, SECOND, THIRD]);
      expect(readDeliveries(db)[0]?.attempts).toBe(0);
      time.now += 2_999;
      await relay.deliver();
      expect(gateway.attempts).toHaveLength(3);
      time.now += 1;
      await relay.deliver();
      expect(gateway.attempts).toEqual([FIRST, SECOND, THIRD, SECOND, THIRD]);
      time.now += 2_000;
      await relay.deliver();
      expect(gateway.attempts.slice(5)).toEqual([FIRST, SECOND]);
      time.now += 1_999;
      await relay.deliver();
      expect(gateway.attempts).toHaveLength(7);
      time.now += 1;
      await relay.deliver();
      expect(gateway.attempts).toHaveLength(8);
      time.now = NOW + 24 * HOUR;
      await relay.deliver();
      expect(readDeliveries(db)[1]).toMatchObject({
        status: "failed",
        failureCode: "expired",
        attempts: 0,
      });
      expect(gateway.attempts).toHaveLength(8);
    });
  });

  it("keeps queued recipients after token renewal, and requires confirmation for a different audience", async () => {
    await withRelay(async ({ db, gateway, relay }) => {
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.deployment_success);
      enqueue({ db, rawBody });
      relay.processor.execute();
      db.update(destinations)
        .set({ name: "Ops", tokenEncrypted: "renewed-sealed" })
        .where(eq(destinations.id, 1))
        .run();
      await relay.deliver();
      expect(gateway.attempts).toEqual([FIRST]);
      enqueue({ db, rawBody });
      relay.processor.execute();
      db.update(destinations)
        .set({
          name: "Public",
          webhookId: SECOND,
          tokenEncrypted: "other-sealed",
        })
        .where(eq(destinations.id, 1))
        .run();
      await relay.deliver();
      expect(gateway.attempts).toEqual([FIRST]);
      expect(readDeliveries(db)).toMatchObject([
        {
          status: "sent",
          destinationName: "Channel 1",
          destinationWebhookId: FIRST,
        },
        {
          status: "failed",
          destinationName: "Ops",
          destinationWebhookId: FIRST,
          failureCode: "recipient_changed",
        },
      ]);
      expect(() => relay.resend.execute({ id: 2 })).toThrow(
        expect.objectContaining({ code: "recipient_confirmation_required" }),
      );
      const confirmPublic = deliveryRecipientConfirmation({
        name: "Public",
        webhookId: SECOND,
        threadId: "",
      });
      db.update(destinations)
        .set({ name: "News" })
        .where(eq(destinations.id, 1))
        .run();
      expect(() =>
        relay.resend.execute({ id: 2, recipientConfirmation: confirmPublic }),
      ).toThrow(
        expect.objectContaining({ code: "recipient_confirmation_required" }),
      );
      relay.resend.execute({
        id: 2,
        recipientConfirmation: deliveryRecipientConfirmation({
          name: "News",
          webhookId: SECOND,
          threadId: "",
        }),
      });
      await relay.deliver();
      expect(gateway.attempts).toEqual([FIRST, SECOND]);
      expect(readDeliveries(db)[1]).toMatchObject({
        status: "sent",
        destinationName: "Ops",
        destinationWebhookId: FIRST,
        retryDestinationName: "News",
        retryWebhookId: SECOND,
      });
    });
  });

  it("quarantines a refused webhook, resumes after replacement, and bounds unavailable retries", async () => {
    await withRelay(async ({ db, gateway, relay, time }) => {
      registerDestination({ db, id: 2, webhookId: FIRST, threadId: THREAD });
      insertRule({
        db,
        rule: { ...BASE_RULE, destinationIds: ["1", "2"] },
      });
      gateway.results.set(FIRST, [
        { status: "refused", code: "webhook_refused" },
      ]);
      enqueue({
        db,
        rawBody: JSON.stringify(DOKPLOY_PAYLOADS.deployment_success),
      });
      relay.processor.execute();
      await relay.deliver();
      await relay.deliver();
      expect(gateway.attempts).toEqual([FIRST]);
      expect(readDeliveries(db).map(({ status }) => status)).toEqual([
        "failed",
        "failed",
      ]);
      expect(() => relay.resend.execute({ id: 1 })).toThrow(
        expect.objectContaining({ code: "webhook_refused" }),
      );
      db.update(destinations)
        .set({
          webhookId: SECOND,
          tokenEncrypted: "replacement-sealed",
          status: "ok",
        })
        .where(eq(destinations.id, 1))
        .run();
      relay.resend.execute({
        id: 1,
        recipientConfirmation: deliveryRecipientConfirmation({
          name: "Channel 1",
          webhookId: SECOND,
          threadId: "",
        }),
      });
      expect(() => relay.resend.execute({ id: 1 })).toThrow(
        expect.objectContaining({ code: "delivery_not_failed" }),
      );
      const unavailable = {
        status: "unavailable",
        code: "discord_unavailable",
      } satisfies SendResult;
      gateway.results.set(
        SECOND,
        Array.from({ length: 6 }, () => unavailable),
      );
      await relay.deliver();
      for (const delay of [5_000, 30_000, 120_000, 600_000, 1_800_000]) {
        time.now += delay - 1;
        const before = gateway.attempts.length;
        await relay.deliver();
        expect(gateway.attempts).toHaveLength(before);
        time.now += 1;
        await relay.deliver();
      }
      expect(gateway.attempts).toEqual([
        FIRST,
        SECOND,
        SECOND,
        SECOND,
        SECOND,
        SECOND,
        SECOND,
      ]);
      expect(readDeliveries(db)[0]).toMatchObject({
        status: "failed",
        failureCode: "discord_unavailable",
        attempts: 6,
      });
      time.now += HOUR;
      await relay.deliver();
      expect(gateway.attempts).toHaveLength(7);
    });
  });

  it("finishes a due backup watch while unrelated receipts keep arriving", async () => {
    await withRelay(async ({ db, relay, time }) => {
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.database_backup_success);
      enqueue({ db, rawBody, receivedAt: NOW - 24 * HOUR });
      enqueue({ db, rawBody });
      db.update(relayState).set({ defaultDestinationId: null }).run();
      relay.processor.execute();
      time.now += 26 * HOUR;
      db.update(relayState)
        .set({ lastTickAt: time.now - 60_000 })
        .run();
      for (let index = 0; index < 51; index++) {
        enqueue({ db, rawBody: "{}", receivedAt: time.now });
      }
      relay.processor.execute();
      relay.late.execute();
      expect(
        db.select().from(messages).where(eq(messages.origin, "relay")).all(),
      ).toEqual([]);
      for (let index = 0; index < 51; index++) {
        enqueue({ db, rawBody: "{}", receivedAt: time.now });
      }
      time.now += 1_000;
      relay.processor.execute();
      relay.late.execute();
      expect(
        db.select().from(messages).where(eq(messages.origin, "relay")).all(),
      ).toHaveLength(1);
    });
  });

  it("alerts exactly once for each silence when a backup arrives behind the watch watermark", async () => {
    await withRelay(async ({ db, relay, time }) => {
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.database_backup_success);
      const readAlerts = () =>
        db.select().from(messages).where(eq(messages.origin, "relay")).all();
      db.update(relayState).set({ defaultDestinationId: null }).run();
      enqueue({ db, rawBody, receivedAt: NOW - 24 * HOUR });
      enqueue({ db, rawBody });
      relay.processor.execute();
      time.now += 26 * HOUR;
      db.update(relayState)
        .set({ lastTickAt: time.now - 60_000 })
        .run();
      for (let index = 0; index < 51; index++) {
        enqueue({ db, rawBody: "{}", receivedAt: time.now });
      }
      relay.processor.execute();
      relay.late.execute();
      expect(readAlerts()).toHaveLength(0);

      for (let index = 0; index < 50; index++) {
        enqueue({ db, rawBody: "{}", receivedAt: time.now });
      }
      enqueue({ db, rawBody, receivedAt: time.now });
      relay.processor.execute();
      relay.late.execute();
      expect(readAlerts()).toHaveLength(1);
      relay.processor.execute();
      relay.late.execute();
      expect(readAlerts()).toHaveLength(1);

      time.now += 26 * HOUR;
      db.update(relayState)
        .set({ lastTickAt: time.now - 60_000 })
        .run();
      relay.late.execute();
      expect(readAlerts()).toHaveLength(2);
      time.now += 60_000;
      relay.late.execute();
      expect(readAlerts().map((alert) => alert.lateBackupOfId)).toEqual([
        2, 104,
      ]);
    });
  });

  it("rebases an impossible persisted observation window after restart", async () => {
    await withRelay(async ({ db, directory, gateway, relay, time }) => {
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.database_backup_success);
      enqueue({ db, rawBody, receivedAt: NOW - 24 * HOUR });
      enqueue({ db, rawBody, receivedAt: NOW });
      db.update(relayState).set({ defaultDestinationId: null }).run();
      relay.processor.execute();
      time.now += 48 * HOUR;
      relay.late.execute();
      time.now = NOW + 60_000;
      const restart = openDatabase(directory);
      try {
        const { late } = useCases({
          db: restart.db,
          gateway,
          now: () => time.now,
        });
        late.execute();
        expect(db.select().from(relayState).get()).toMatchObject({
          lastTickAt: time.now,
          watchSince: time.now,
        });
        expect(
          db.select().from(messages).where(eq(messages.origin, "relay")).all(),
        ).toEqual([]);
        for (let minute = 0; minute < 26 * 60; minute++) {
          time.now += 60_000;
          late.execute();
        }
        expect(
          db.select().from(messages).where(eq(messages.origin, "relay")).all(),
        ).toHaveLength(1);
      } finally {
        restart.sqlite.close();
      }
    });
  });

  it("gives a long outage a new observation window and emits one alert across workers", async () => {
    await withRelay(async ({ db, gateway, directory, relay, time }) => {
      const rawBody = JSON.stringify(DOKPLOY_PAYLOADS.database_backup_success);
      enqueue({ db, rawBody, receivedAt: NOW - 24 * HOUR });
      enqueue({ db, rawBody, receivedAt: NOW });
      // Only late backup alerts should use this destination.
      db.update(relayState).set({ defaultDestinationId: null }).run();
      insertRule({
        db,
        rule: { ...BASE_RULE, events: ["late_backup"] },
      });
      relay.processor.execute();
      time.now += 30 * HOUR;
      relay.late.execute();
      expect(
        db.select().from(messages).where(eq(messages.origin, "relay")).all(),
      ).toEqual([]);
      // Keep the worker's durable tick fresh throughout the observation window.
      for (let minute = 0; minute < 26 * 60 - 1; minute++) {
        time.now += 60_000;
        relay.late.execute();
      }
      expect(readDeliveries(db)).toEqual([]);
      time.now += 60_000;
      const second = openDatabase(directory);
      try {
        const anotherWorker = useCases({
          db: second.db,
          gateway,
          now: () => time.now,
        });
        anotherWorker.late.execute();
        relay.late.execute();
        await Promise.all([anotherWorker.deliver(), relay.deliver()]);
      } finally {
        second.sqlite.close();
      }
      relay.late.execute();
      expect(
        db.select().from(messages).where(eq(messages.origin, "relay")).all(),
      ).toMatchObject([
        {
          kind: "late_backup",
          rawBody: null,
          processedAt: time.now,
          receivedAt: time.now,
        },
      ]);
      expect(gateway.sent).toHaveLength(1);
      expect(gateway.sent[0]?.message.embeds[0]?.title).toBe(
        "Sauvegarde en retard",
      );
    });
  });
});
