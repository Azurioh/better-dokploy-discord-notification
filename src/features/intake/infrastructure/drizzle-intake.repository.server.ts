import { eq } from "drizzle-orm";
import type {
  IntakeConnection,
  IntakeCredential,
  IntakeRepository,
  ReceivedMessage,
} from "@/features/intake/application/ports";
import type { RelayDatabase } from "@/shared/db/database.server";
import { messages, relayState } from "@/shared/db/schema.server";
import { InternalError } from "@/shared/errors/relay-error";

const STATE_ID = 1;
const STATE_ROW = eq(relayState.id, STATE_ID);
const IMMEDIATE = { behavior: "immediate" } as const;

function readHash(db: Pick<RelayDatabase["db"], "select">): string {
  const state = db
    .select({ hash: relayState.intakeSecretHash })
    .from(relayState)
    .where(STATE_ROW)
    .get();
  if (!state) {
    throw new InternalError();
  }
  return state.hash;
}

/** Stores intake deliveries and the connection state in the relay database. */
export class DrizzleIntakeRepository implements IntakeRepository {
  constructor(private readonly db: RelayDatabase["db"]) {}

  /** Reads the active digest for authorization. */
  getHash(): string {
    return readHash(this.db);
  }

  /** Reads the owner's connection settings and current verification time. */
  getConnection(): IntakeConnection {
    const state = this.db
      .select({
        encrypted: relayState.intakeSecretEncrypted,
        lastTestAt: relayState.lastTestAt,
      })
      .from(relayState)
      .where(STATE_ROW)
      .get();
    if (!state) {
      throw new InternalError();
    }
    return state;
  }

  /** Inserts a delivery if its credential is still current, including any test timestamp. */
  store(params: {
    message: ReceivedMessage;
    acceptsHash: (hash: string) => boolean;
  }): boolean {
    const { message, acceptsHash } = params;
    return this.db.transaction((tx) => {
      if (!acceptsHash(readHash(tx))) {
        return false;
      }
      tx.insert(messages)
        .values({
          origin: "dokploy",
          processedAt: null,
          rawBody: message.rawBody,
          receivedAt: message.receivedAt,
        })
        .run();
      if (message.isTest) {
        tx.update(relayState)
          .set({ lastTestAt: message.receivedAt })
          .where(STATE_ROW)
          .run();
      }
      return true;
    }, IMMEDIATE);
  }

  /** Atomically changes the credential and waits for a test of the new address. */
  replace(credential: IntakeCredential): void {
    const changed = this.db
      .update(relayState)
      .set({
        intakeSecretHash: credential.hash,
        intakeSecretEncrypted: credential.encrypted,
        lastTestAt: null,
      })
      .where(STATE_ROW)
      .run();
    if (changed.changes !== STATE_ID) {
      throw new InternalError();
    }
  }
}
