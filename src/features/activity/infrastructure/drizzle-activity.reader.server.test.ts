import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DrizzleActivityReader } from "@/features/activity/infrastructure/drizzle-activity.reader.server";
import {
  migrateDatabase,
  openDatabase,
  type RelayDatabase,
} from "@/shared/db/database.server";
import {
  deliveries,
  destinations,
  environments,
  messages,
} from "@/shared/db/schema.server";

const FAKE_ADDRESS =
  "https://discord.com/api/webhooks/100000000000000001/fake-token-for-tests";

describe("SQLite activity history", () => {
  let directory: string;
  let database: RelayDatabase;
  let reader: DrizzleActivityReader;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "relais-activity-"));
    database = openDatabase(directory);
    migrateDatabase(database);
    reader = new DrizzleActivityReader(database.db);
  });

  afterEach(() => {
    database.sqlite.close();
    rmSync(directory, { recursive: true, force: true });
  });

  it("enriches display only, filters actual delivery failures and excludes credentials", () => {
    const { db } = database;
    db.insert(environments)
      .values({ id: "env", name: "Production", updatedAt: 20 })
      .run();
    db.insert(messages)
      .values([
        {
          id: 1,
          origin: "dokploy",
          receivedAt: 1,
          processedAt: 1,
          environmentId: "env",
          kind: "deployment_failure",
        },
        {
          id: 2,
          origin: "dokploy",
          receivedAt: 2,
          processedAt: 2,
          environmentId: "env",
          environmentName: "Staging",
          rawBody: JSON.stringify({
            embeds: [{ title: "Test", description: FAKE_ADDRESS }],
          }),
          kind: "deployment_success",
        },
      ])
      .run();
    db.insert(destinations)
      .values({
        id: 1,
        name: "alerts",
        webhookId: "100000000000000001",
        tokenEncrypted: "encrypted-fake-token",
        webhookName: "Relais",
        createdAt: 1,
      })
      .run();
    db.insert(deliveries)
      .values({
        messageId: 2,
        ruleKey: "default",
        destinationId: 1,
        destinationName: "alerts",
        destinationWebhookId: "100000000000000001",
        destinationThreadId: "",
        status: "failed",
        failedAt: 20,
        createdAt: 2,
        payload: JSON.stringify({
          username: "Relais",
          content: FAKE_ADDRESS,
          embeds: [],
          allowed_mentions: { users: ["100000000000000002"] },
          webhook_id: "100000000000000001",
        }),
      })
      .run();
    expect(
      reader
        .list({ failuresOnly: false, before: null, limit: 50 })
        .map(({ environment }) => environment),
    ).toEqual(["Staging", "Production"]);
    expect(
      reader
        .list({ failuresOnly: true, before: null, limit: 50 })
        .map(({ id }) => id),
    ).toEqual([2]);
    expect(reader.recentFailures(20)).toEqual({
      count: 1,
      single: {
        channel: "alerts",
        failedAt: 20,
        messageId: 2,
        retrying: false,
      },
    });
    expect(reader.recentFailures(21)).toEqual({ count: 0, single: null });
    expect(reader.findMessage(2)).toMatchObject({
      original: { kind: "embed" },
      deliveries: [{ payload: { username: "Relais" } }],
    });
    const answer = JSON.stringify(reader.findMessage(2));
    expect(answer).not.toMatch(
      /fake-token|100000000000000001|100000000000000002|rawBody|webhook_id/,
    );
    expect(reader.findMessage(1)?.event.environment).toBe("Production");
    expect(
      db.select({ environment: messages.environmentName }).from(messages).all(),
    ).toEqual([{ environment: null }, { environment: "Staging" }]);
  });

  it("bounds long embedded and raw intake previews", () => {
    database.db
      .insert(messages)
      .values([
        {
          id: 1,
          origin: "dokploy",
          receivedAt: 1,
          rawBody: JSON.stringify({
            embeds: [{ title: "Journal", description: "x".repeat(24_000) }],
          }),
        },
        {
          id: 2,
          origin: "dokploy",
          receivedAt: 1,
          rawBody:
            '{"webhook_id":"100000000000000001","webhook_token":"fake-token"}',
        },
      ])
      .run();
    const embed = reader.findMessage(1)?.original;
    expect(embed?.kind).toBe("embed");
    if (embed?.kind === "embed") {
      const [{ title, description }] = embed.message.embeds;
      expect(title).toBe("Journal");
      expect(description).toHaveLength(
        20_000 - title.length - "Dokploy".length,
      );
    }
    const raw = reader.findMessage(2)?.original;
    expect(raw?.kind).toBe("text");
    expect(JSON.stringify(raw)).not.toMatch(/100000000000000001|fake-token/);
  });

  it("uses indexed cursor pages under 100 ms with 50,000 messages", () => {
    const { sqlite } = database;
    sqlite.exec(`
      WITH RECURSIVE seq(id) AS (VALUES(1) UNION ALL SELECT id + 1 FROM seq WHERE id < 50000)
      INSERT INTO messages (id, origin, received_at, processed_at)
      SELECT id, 'dokploy', id, id FROM seq;
      INSERT INTO deliveries (
        message_id, rule_key, destination_name, destination_webhook_id, destination_thread_id, payload, status, created_at)
      SELECT id, 'default', 'alerts', '100000000000000001', '', '{}', 'sent', id FROM messages;
      UPDATE deliveries SET status = 'failed', failed_at = 42000 WHERE message_id = 42000;
    `);
    for (const failuresOnly of [false, true]) {
      const selection = { failuresOnly, before: 49_000, limit: 51 };
      const { sql, params } = reader.pageQuery(selection).toSQL();
      const plan = sqlite
        .prepare<unknown[], { detail: string }>(`EXPLAIN QUERY PLAN ${sql}`)
        .all(...params);
      expect(plan.map(({ detail }) => detail).join("\n")).toMatch(
        /SEARCH messages USING INTEGER PRIMARY KEY/,
      );
      expect(plan.map(({ detail }) => detail).join("\n")).toMatch(
        /SEARCH deliveries USING INDEX deliveries_message_rule_destination/,
      );
      const start = performance.now();
      expect(reader.list(selection)).toHaveLength(failuresOnly ? 1 : 51);
      expect(performance.now() - start).toBeLessThan(100);
    }
  });
});
