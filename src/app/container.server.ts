import { timingSafeEqual } from "node:crypto";
import { getConfig } from "@/app/config.server";
import { CheckSession } from "@/features/auth/application/check-session.use-case";
import { LogIn } from "@/features/auth/application/log-in.use-case";
import { LogOut } from "@/features/auth/application/log-out.use-case";
import { DrizzleAuthRepository } from "@/features/auth/infrastructure/drizzle-auth.repository.server";
import { scryptPasswordHasher } from "@/features/auth/infrastructure/scrypt-password-hasher.server";
import { ReceiveMessage } from "@/features/intake/application/receive-message.use-case";
import { DrizzleIntakeRepository } from "@/features/intake/infrastructure/drizzle-intake.repository.server";
import { openDatabase } from "@/shared/db/database.server";
import { systemClock } from "@/shared/providers/clock";
import { hashToken, randomToken } from "@/shared/providers/random.server";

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
  return {
    database,
    checkSession: new CheckSession(dependencies),
    logIn: new LogIn(dependencies),
    logOut: new LogOut(dependencies),
    receiveMessage: new ReceiveMessage({
      repository: new DrizzleIntakeRepository(database.db),
      clock: systemClock,
      digest: hashToken,
      matches: matchesDigest,
    }),
  };
}

let container: ReturnType<typeof createContainer> | undefined;

/** Opens the SSR bundle's connection on first use and assembles use cases. */
export function getContainer() {
  container ??= createContainer();
  return container;
}
