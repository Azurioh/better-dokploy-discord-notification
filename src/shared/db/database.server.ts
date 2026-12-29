import { mkdirSync } from "node:fs";
import { join } from "node:path";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { readMigrationFiles } from "drizzle-orm/migrator";
import * as schema from "@/shared/db/schema.server";

const DATABASE_FILENAME = "relais.db";
const MIGRATIONS = "drizzle";
const BUSY_TIMEOUT_MS = 5000;
const WAL_RETRY_INTERVAL_MS = 25;

function enableWal(sqlite: Sqlite.Database) {
  const deadline = performance.now() + BUSY_TIMEOUT_MS;
  const waitSignal = new Int32Array(
    new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT),
  );
  let remaining = BUSY_TIMEOUT_MS;
  do {
    try {
      sqlite.pragma("journal_mode = WAL");
      return;
    } catch (error) {
      remaining = deadline - performance.now();
      if (
        !(error instanceof Sqlite.SqliteError) ||
        error.code !== "SQLITE_BUSY" ||
        remaining <= 0
      ) {
        throw error;
      }
      // SQLite can report BUSY immediately when two processes first switch to WAL.
      Atomics.wait(
        waitSignal,
        0,
        0,
        Math.min(remaining, WAL_RETRY_INTERVAL_MS),
      );
    }
  } while (remaining > 0);
}

/** Opens a relay database with the production connection settings. */
export function openDatabase(dataDir: string) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const sqlite = new Sqlite(join(dataDir, DATABASE_FILENAME), {
    timeout: BUSY_TIMEOUT_MS,
  });
  try {
    enableWal(sqlite);
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("synchronous = NORMAL");
    return { sqlite, db: drizzle(sqlite, { schema }) };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

/** An open SQLite connection and its typed Drizzle client. */
export type RelayDatabase = ReturnType<typeof openDatabase>;

/** Applies pending migrations while holding the SQLite write lock. */
export function migrateDatabase({ sqlite }: RelayDatabase) {
  const migrations = readMigrationFiles({ migrationsFolder: MIGRATIONS });
  sqlite
    .transaction(() => {
      sqlite.exec(
        "CREATE TABLE IF NOT EXISTS __drizzle_migrations (id INTEGER PRIMARY KEY, hash TEXT NOT NULL, created_at NUMERIC NOT NULL)",
      );
      const latest = sqlite
        .prepare<[], { created_at: number }>(
          "SELECT created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1",
        )
        .get();
      const record = sqlite.prepare<[string, number]>(
        "INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)",
      );
      for (const migration of migrations) {
        if (!latest || latest.created_at < migration.folderMillis) {
          for (const statement of migration.sql) {
            sqlite.exec(statement);
          }
          record.run(migration.hash, migration.folderMillis);
        }
      }
    })
    .immediate();
}
