import type { AppConfig } from "@/app/config.server";
import { SyncPassword } from "@/features/auth/application/sync-password.use-case";
import { DrizzleAuthRepository } from "@/features/auth/infrastructure/drizzle-auth.repository.server";
import { scryptPasswordHasher } from "@/features/auth/infrastructure/scrypt-password-hasher.server";
import { migrateDatabase, openDatabase } from "@/shared/db/database.server";
import { systemClock } from "@/shared/providers/clock";
import { hashToken, randomToken } from "@/shared/providers/random.server";
import { createSecretBox } from "@/shared/security/secret-box.server";

/** Associated data label for the stored intake secret. */
export const INTAKE_SECRET_PURPOSE = "intake-secret";

/** Migrates the database, initializes relay state and synchronizes the configured password. */
export async function boot(config: AppConfig): Promise<void> {
  const database = openDatabase(config.DATA_DIR);
  try {
    migrateDatabase(database);
    const repository = new DrizzleAuthRepository(database.db);
    const hasher = scryptPasswordHasher;
    if (repository.findPasswordHash() === null) {
      const intakeSecret = randomToken();
      repository.initialize({
        intakeSecretHash: hashToken(intakeSecret),
        intakeSecretEncrypted: createSecretBox(config.APP_SECRET).encrypt({
          value: intakeSecret,
          purpose: INTAKE_SECRET_PURPOSE,
        }),
        passwordHash: await hasher.hash(config.APP_PASSWORD),
        watchSince: systemClock.now(),
      });
    }
    await new SyncPassword({ repository, hasher }).execute(config.APP_PASSWORD);
  } finally {
    database.sqlite.close();
  }
}
