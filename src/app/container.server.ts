import { timingSafeEqual } from "node:crypto";
import { INTAKE_SECRET_PURPOSE } from "@/app/boot.server";
import { getConfig } from "@/app/config.server";
import { CheckSession } from "@/features/auth/application/check-session.use-case";
import { LogIn } from "@/features/auth/application/log-in.use-case";
import { LogOut } from "@/features/auth/application/log-out.use-case";
import { DrizzleAuthRepository } from "@/features/auth/infrastructure/drizzle-auth.repository.server";
import { scryptPasswordHasher } from "@/features/auth/infrastructure/scrypt-password-hasher.server";
import { GetConnection } from "@/features/intake/application/get-connection.use-case";
import { ReceiveMessage } from "@/features/intake/application/receive-message.use-case";
import { ReplaceIntakeAddress } from "@/features/intake/application/replace-intake-address.use-case";
import { RevealIntakeAddress } from "@/features/intake/application/reveal-intake-address.use-case";
import { DrizzleIntakeRepository } from "@/features/intake/infrastructure/drizzle-intake.repository.server";
import { openDatabase } from "@/shared/db/database.server";
import { systemClock } from "@/shared/providers/clock";
import { hashToken, randomToken } from "@/shared/providers/random.server";

import {
  createSecretBox,
  SecretDecryptionError,
} from "@/shared/security/secret-box.server";

function matchesDigest({
  expected,
  actual,
}: {
  expected: string;
  actual: string;
}) {
  const storedDigest = Buffer.from(expected, "hex");
  const presentedDigest = Buffer.from(actual, "hex");
  return (
    storedDigest.length === presentedDigest.length &&
    timingSafeEqual(storedDigest, presentedDigest)
  );
}

function createContainer() {
  const config = getConfig();
  const database = openDatabase(config.DATA_DIR);
  const repository = new DrizzleAuthRepository(database.db);
  const dependencies = {
    repository,
    hasher: scryptPasswordHasher,
    tokens: { create: randomToken, digest: hashToken },
    clock: systemClock,
  };
  const intakeRepository = new DrizzleIntakeRepository(database.db);
  const box = createSecretBox(config.APP_SECRET);
  const address = {
    repository: intakeRepository,
    origin: config.APP_URL,
    open(value: string) {
      try {
        return box.decrypt({ value, purpose: INTAKE_SECRET_PURPOSE });
      } catch (error) {
        if (error instanceof SecretDecryptionError) {
          return null;
        }
        throw error;
      }
    },
  };
  return {
    database,
    checkSession: new CheckSession(dependencies),
    logIn: new LogIn(dependencies),
    logOut: new LogOut(dependencies),
    receiveMessage: new ReceiveMessage({
      repository: intakeRepository,
      clock: systemClock,
      digest: hashToken,
      matches: matchesDigest,
    }),
    getConnection: new GetConnection({
      ...address,
      timeZone: config.TZ,
      clock: systemClock,
    }),
    revealIntakeAddress: new RevealIntakeAddress(address),
    replaceIntakeAddress: new ReplaceIntakeAddress({
      repository: intakeRepository,
      create: randomToken,
      digest: hashToken,
      seal: (value) => box.encrypt({ value, purpose: INTAKE_SECRET_PURPOSE }),
    }),
  };
}

let container: ReturnType<typeof createContainer> | undefined;

/** Opens the SSR bundle's connection on first use and assembles use cases. */
export function getContainer() {
  container ??= createContainer();
  return container;
}
