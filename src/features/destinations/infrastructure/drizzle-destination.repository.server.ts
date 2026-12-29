import { and, asc, count, eq } from "drizzle-orm";
import type { DestinationRepository } from "@/features/destinations/application/ports";
import type {
  Destination,
  StoredDestination,
} from "@/features/destinations/domain/destination";
import { DestinationError } from "@/features/destinations/domain/errors";
import type { RelayDatabase } from "@/shared/db/database.server";
import {
  deliveries,
  destinations,
  relayState,
  ruleDestinations,
  rules,
} from "@/shared/db/schema.server";

const IMMEDIATE = { behavior: "immediate" } as const;
type Reader = Pick<RelayDatabase["db"], "select">;

function findDestination(params: {
  db: Reader;
  id: number;
}): StoredDestination | null {
  return (
    params.db
      .select()
      .from(destinations)
      .where(eq(destinations.id, params.id))
      .get() ?? null
  );
}

function checkAvailability(params: {
  db: Reader;
  input: Parameters<DestinationRepository["assertAvailable"]>[0];
}): void {
  const {
    db,
    input: { id, name, address },
  } = params;
  if (address) {
    const duplicate = db
      .select({ id: destinations.id, name: destinations.name })
      .from(destinations)
      .where(
        and(
          eq(destinations.webhookId, address.webhookId),
          eq(destinations.threadId, address.threadId),
        ),
      )
      .get();
    if (duplicate && duplicate.id !== id) {
      throw new DestinationError({
        code: "destination_duplicate",
        status: 409,
        context: { name: duplicate.name },
      });
    }
  }
  const named = db
    .select({ id: destinations.id })
    .from(destinations)
    .where(eq(destinations.name, name))
    .get();
  if (named && named.id !== id) {
    throw new DestinationError({ code: "destination_name_taken", status: 409 });
  }
}

/** Stores destinations and checks configuration references inside SQLite transactions. */
export class DrizzleDestinationRepository implements DestinationRepository {
  constructor(private readonly db: RelayDatabase["db"]) {}

  /** Returns destination summaries without selecting any credential columns. */
  list(): Destination[] {
    return this.db
      .select({
        id: destinations.id,
        name: destinations.name,
        webhookName: destinations.webhookName,
        status: destinations.status,
        lastSentAt: destinations.lastSentAt,
        ruleCount: count(ruleDestinations.ruleId),
      })
      .from(destinations)
      .leftJoin(
        ruleDestinations,
        eq(ruleDestinations.destinationId, destinations.id),
      )
      .groupBy(destinations.id)
      .orderBy(asc(destinations.id))
      .all();
  }

  /** Finds the stored destination for use within the server. */
  find(id: number): StoredDestination | null {
    return findDestination({ db: this.db, id });
  }

  /** Checks for duplicates before performing an external request. */
  assertAvailable(
    input: Parameters<DestinationRepository["assertAvailable"]>[0],
  ): void {
    checkAvailability({ db: this.db, input });
  }

  /** Stores a tested destination after checking uniqueness under the write lock. */
  add(record: Omit<StoredDestination, "id">): void {
    this.db.transaction((tx) => {
      checkAvailability({
        db: tx,
        input: { name: record.name, address: record },
      });
      tx.insert(destinations).values(record).run();
    }, IMMEDIATE);
  }

  /** Applies a tested replacement if the edited address is current. */
  update(params: Parameters<DestinationRepository["update"]>[0]): void {
    const { current, name, connection } = params;
    this.db.transaction((tx) => {
      const latest = findDestination({ db: tx, id: current.id });
      if (
        !latest ||
        latest.tokenEncrypted !== current.tokenEncrypted ||
        latest.name !== current.name
      ) {
        throw new DestinationError({
          code: "destination_changed",
          status: 409,
        });
      }
      checkAvailability({
        db: tx,
        input: { id: current.id, name, address: connection },
      });
      tx.update(destinations)
        .set(connection ? { ...connection, name, status: "ok" } : { name })
        .where(eq(destinations.id, current.id))
        .run();
      if (
        connection &&
        (latest.webhookId !== connection.webhookId ||
          latest.threadId !== connection.threadId)
      ) {
        tx.update(deliveries)
          .set({
            status: "failed",
            failureCode: "recipient_changed",
            failedAt: connection.lastSentAt,
            nextAttemptAt: null,
          })
          .where(
            and(
              eq(deliveries.destinationId, current.id),
              eq(deliveries.status, "pending"),
            ),
          )
          .run();
      }
    }, IMMEDIATE);
  }

  /** Deletes an unused destination after checking its rule and default references. */
  delete(id: number): void {
    this.db.transaction((tx) => {
      const ruleNames = tx
        .select({ name: rules.name })
        .from(ruleDestinations)
        .innerJoin(rules, eq(ruleDestinations.ruleId, rules.id))
        .where(eq(ruleDestinations.destinationId, id))
        .orderBy(asc(rules.id))
        .all();
      const defaultDestination = Boolean(
        tx
          .select({ id: relayState.id })
          .from(relayState)
          .where(eq(relayState.defaultDestinationId, id))
          .get(),
      );
      if (ruleNames.length > 0 || defaultDestination) {
        throw new DestinationError({
          code: "destination_in_use",
          status: 409,
          context: {
            rules: ruleNames.map(({ name }) => name).join(", "),
            defaultDestination,
          },
        });
      }
      const result = tx
        .delete(destinations)
        .where(eq(destinations.id, id))
        .run();
      if (result.changes === 0) {
        throw new DestinationError({
          code: "destination_not_found",
          status: 404,
        });
      }
    }, IMMEDIATE);
  }

  /** Records the result only against the credential that was tested. */
  finishTest(
    params: Parameters<DestinationRepository["finishTest"]>[0],
  ): boolean {
    const { claimed, state } = params;
    const result = this.db
      .update(destinations)
      .set(state)
      .where(
        and(
          eq(destinations.id, claimed.id),
          eq(destinations.tokenEncrypted, claimed.tokenEncrypted),
        ),
      )
      .run();
    return result.changes > 0;
  }
}
