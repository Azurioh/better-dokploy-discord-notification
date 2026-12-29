import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  migrateDatabase,
  openDatabase,
  type RelayDatabase,
} from "@/shared/db/database.server";

/** Runs a test with an isolated temporary database directory. */
export async function withDataDirectory(
  run: (directory: string) => unknown | Promise<unknown>,
) {
  const directory = mkdtempSync(join(tmpdir(), "relais-test-"));
  try {
    await run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Runs a test with a migrated database and closes it before cleanup. */
export async function withTestDatabase(
  run: (database: RelayDatabase) => unknown | Promise<unknown>,
) {
  await withDataDirectory(async (directory) => {
    const database = openDatabase(directory);
    try {
      migrateDatabase(database);
      await run(database);
    } finally {
      database.sqlite.close();
    }
  });
}
