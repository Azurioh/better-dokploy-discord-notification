import { eq, lte } from "drizzle-orm";
import type {
  AuthRepository,
  LoginReservation,
  Session,
} from "@/features/auth/application/ports";
import {
  LOGIN_WINDOW_MS,
  loginWaitMinutes,
} from "@/features/auth/domain/login-throttle";
import type { RelayDatabase } from "@/shared/db/database.server";
import { loginAttempts, relayState, sessions } from "@/shared/db/schema.server";
import { InternalError } from "@/shared/errors/relay-error";

const STATE_ID = 1;
const IMMEDIATE = { behavior: "immediate" } as const;

type InitialState = Pick<
  typeof relayState.$inferInsert,
  "intakeSecretHash" | "intakeSecretEncrypted" | "passwordHash" | "watchSince"
>;

/** Implements persistent authentication using SQLite transactions. */
export class DrizzleAuthRepository implements AuthRepository {
  constructor(private readonly db: RelayDatabase["db"]) {}

  initialize(state: InitialState): void {
    this.db.transaction((tx) => {
      tx.insert(relayState)
        .values({ id: STATE_ID, ...state })
        .onConflictDoNothing()
        .run();
    }, IMMEDIATE);
  }

  reserveLogin(params: { clientKey: string; now: number }): LoginReservation {
    const { clientKey, now } = params;
    return this.db.transaction((tx) => {
      tx.delete(loginAttempts)
        .where(lte(loginAttempts.attemptedAt, now - LOGIN_WINDOW_MS))
        .run();
      const attempts = tx.select().from(loginAttempts).all();
      const minutes = loginWaitMinutes({ attempts, clientKey, now });
      if (minutes > 0) {
        return { minutes };
      }
      const state = tx
        .select({ passwordHash: relayState.passwordHash })
        .from(relayState)
        .where(eq(relayState.id, STATE_ID))
        .get();
      if (!state) {
        throw new InternalError();
      }
      const attempt = tx
        .insert(loginAttempts)
        .values({ clientKey, attemptedAt: now })
        .returning({ id: loginAttempts.id })
        .get();
      return { id: attempt.id, passwordHash: state.passwordHash };
    }, IMMEDIATE);
  }

  completeLogin(params: {
    id: number;
    passwordHash: string;
    session: Session;
    previousTokenHash?: string;
  }): boolean {
    const { id, passwordHash, session, previousTokenHash } = params;
    return this.db.transaction((tx) => {
      const current = tx
        .select({ passwordHash: relayState.passwordHash })
        .from(relayState)
        .where(eq(relayState.id, STATE_ID))
        .get();
      if (current?.passwordHash !== passwordHash) {
        return false;
      }
      tx.delete(loginAttempts).where(eq(loginAttempts.id, id)).run();
      tx.delete(sessions)
        .where(lte(sessions.expiresAt, session.createdAt))
        .run();
      if (previousTokenHash) {
        tx.delete(sessions)
          .where(eq(sessions.tokenHash, previousTokenHash))
          .run();
      }
      tx.insert(sessions).values(session).run();
      return true;
    }, IMMEDIATE);
  }

  findSession(tokenHash: string): Session | null {
    return (
      this.db
        .select()
        .from(sessions)
        .where(eq(sessions.tokenHash, tokenHash))
        .get() ?? null
    );
  }

  deleteSession(tokenHash: string): void {
    this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
  }

  findPasswordHash(): string | null {
    return (
      this.db
        .select({ passwordHash: relayState.passwordHash })
        .from(relayState)
        .where(eq(relayState.id, STATE_ID))
        .get()?.passwordHash ?? null
    );
  }

  rotatePassword(params: {
    previousHash: string;
    passwordHash: string;
  }): boolean {
    return this.db.transaction((tx) => {
      const state = tx
        .select({ passwordHash: relayState.passwordHash })
        .from(relayState)
        .where(eq(relayState.id, STATE_ID))
        .get();
      if (state?.passwordHash !== params.previousHash) {
        return false;
      }
      tx.update(relayState)
        .set({ passwordHash: params.passwordHash })
        .where(eq(relayState.id, STATE_ID))
        .run();
      tx.delete(sessions).run();
      return true;
    }, IMMEDIATE);
  }
}
