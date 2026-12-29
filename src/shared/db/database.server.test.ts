import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { migrateDatabase, openDatabase } from "@/shared/db/database.server";
import {
  withDataDirectory,
  withTestDatabase,
} from "@/shared/testing/test-database.server";

it("migrates an empty database and enables the production SQLite policies", async () => {
  await withTestDatabase((database) => {
    const { sqlite } = database;
    expect(sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(sqlite.pragma("busy_timeout", { simple: true })).toBe(5000);
    expect(sqlite.pragma("synchronous", { simple: true })).toBe(1);
    const history = sqlite.prepare(
      "SELECT hash, created_at FROM __drizzle_migrations",
    );
    expect(history.all()).toHaveLength(1);
    const tables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .pluck()
      .all();
    expect(tables).toEqual([
      "__drizzle_migrations",
      "deliveries",
      "destinations",
      "environments",
      "login_attempts",
      "messages",
      "people",
      "refused_webhook_credentials",
      "relay_state",
      "rule_destinations",
      "rule_people",
      "rules",
      "sessions",
      "sqlite_sequence",
      "webhook_controls",
    ]);
    const insertState = sqlite.prepare(
      "INSERT INTO relay_state VALUES (?, 'hash', 'encrypted', 'hash', ?, NULL, 1, NULL)",
    );
    expect(() => insertState.run(2, null)).toThrow(/CHECK constraint failed/);
    expect(() => insertState.run(1, 200)).toThrow(
      /FOREIGN KEY constraint failed/,
    );
    const partialIndex = sqlite
      .prepare(
        "SELECT sql FROM sqlite_master WHERE name = 'messages_unprocessed'",
      )
      .pluck()
      .get();
    expect(partialIndex).toContain("IS NULL");
  });
});

it("requires the original webhook and thread for every delivery", async () => {
  await withTestDatabase(({ sqlite }) => {
    expect(sqlite.pragma("table_info(deliveries)")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "destination_webhook_id", notnull: 1 }),
        expect.objectContaining({ name: "destination_thread_id", notnull: 1 }),
      ]),
    );
  });
});

it("stores the Discord hold only in the shared webhook control", async () => {
  await withTestDatabase(({ sqlite }) => {
    const blockedUntil = expect.objectContaining({ name: "blocked_until" });
    expect(sqlite.pragma("table_info(destinations)")).not.toContainEqual(
      blockedUntil,
    );
    expect(sqlite.pragma("table_info(webhook_controls)")).toContainEqual(
      blockedUntil,
    );
  });
});

it("reopens the same database without migrating again or losing data", async () => {
  await withDataDirectory((directory) => {
    const first = openDatabase(directory);
    try {
      migrateDatabase(first);
      first.sqlite.exec(
        "INSERT INTO messages (origin, received_at) VALUES ('dokploy', 123)",
      );
    } finally {
      first.sqlite.close();
    }

    const second = openDatabase(directory);
    try {
      migrateDatabase(second);
      expect(
        second.sqlite.prepare("SELECT hash FROM __drizzle_migrations").all(),
      ).toHaveLength(1);
      expect(
        second.sqlite.prepare("SELECT received_at FROM messages").get(),
      ).toEqual({ received_at: 123 });
    } finally {
      second.sqlite.close();
    }
  });
});

it("documents the boundary of SQLite durability after a host failure", () => {
  const advice = readFileSync("README.md", "utf8");
  expect(advice).toMatch(/WAL with `synchronous=NORMAL`/);
  expect(advice).toMatch(/Relais process stops/);
  expect(advice).toMatch(
    /power loss.*lose acknowledged receipts.*restore a pending delivery/,
  );
});
