import { and, eq, inArray, sql } from "drizzle-orm";
import type { RelayDatabase } from "@/shared/db/database.server";
import {
  deliveries,
  destinations,
  refusedWebhookCredentials,
  webhookControls,
} from "@/shared/db/schema.server";

const GLOBAL_WEBHOOK = "";

type Transaction = Parameters<
  Parameters<RelayDatabase["db"]["transaction"]>[0]
>[0];
type Credential = Pick<
  typeof destinations.$inferSelect,
  "webhookId" | "threadId" | "tokenEncrypted"
>;

/** Identifies the token used by a stored Discord address. */
export type IdentifyCredential = (address: Credential) => string | null;

/** Reads the global rate limit independently of configured destinations. */
export function globalWebhookHold(db: Transaction): number {
  return (
    db
      .select({ until: webhookControls.blockedUntil })
      .from(webhookControls)
      .where(eq(webhookControls.webhookId, GLOBAL_WEBHOOK))
      .get()?.until ?? 0
  );
}

/** Looks up the active webhook lease and rate-limit hold. */
export function webhookHold(input: {
  db: Transaction;
  webhookId: string;
}): number {
  const { db, webhookId } = input;
  const row = db
    .select()
    .from(webhookControls)
    .where(eq(webhookControls.webhookId, webhookId))
    .get();
  return Math.max(
    row?.leaseUntil ?? 0,
    row?.blockedUntil ?? 0,
    globalWebhookHold(db),
  );
}

/** Claims a webhook under the caller's SQLite write lock. */
export function leaseWebhook(input: {
  db: Transaction;
  webhookId: string;
  leaseUntil: number;
}): void {
  const { db, webhookId, leaseUntil } = input;
  db.insert(webhookControls)
    .values({ webhookId, leaseUntil })
    .onConflictDoUpdate({
      target: webhookControls.webhookId,
      set: { leaseUntil },
    })
    .run();
}

/** Releases a webhook only if the caller still owns its lease. */
export function releaseWebhook(input: {
  db: Transaction;
  webhookId: string;
  leaseUntil: number;
}): boolean {
  const { db, webhookId, leaseUntil } = input;
  return (
    db
      .update(webhookControls)
      .set({ leaseUntil: null })
      .where(
        and(
          eq(webhookControls.webhookId, webhookId),
          eq(webhookControls.leaseUntil, leaseUntil),
        ),
      )
      .run().changes === 1
  );
}

/** Extends a Discord pause for this webhook or for every Discord request. */
export function blockWebhook(input: {
  db: Transaction;
  until: number;
  webhookId?: string;
}): void {
  const { db, until, webhookId = GLOBAL_WEBHOOK } = input;
  db.insert(webhookControls)
    .values({ webhookId, blockedUntil: until })
    .onConflictDoUpdate({
      target: webhookControls.webhookId,
      set: {
        blockedUntil: sql`max(coalesce(${webhookControls.blockedUntil}, ${until}), ${until})`,
      },
    })
    .run();
}

/** Checks whether Discord already rejected this exact credential. */
export function isRefusedCredential(input: {
  db: Transaction;
  webhookId: string;
  credentialDigest: string;
}): boolean {
  const { db, webhookId, credentialDigest } = input;
  return Boolean(
    db
      .select()
      .from(refusedWebhookCredentials)
      .where(
        and(
          eq(refusedWebhookCredentials.webhookId, webhookId),
          eq(refusedWebhookCredentials.credentialDigest, credentialDigest),
        ),
      )
      .get(),
  );
}

/** Refuses this credential and all waiting deliveries addressed to it. */
export function refuseWebhookCredential(input: {
  db: Transaction;
  identifyCredential: IdentifyCredential;
  credentialDigest: string;
  webhookId: string;
  now: number;
}): void {
  const { db, identifyCredential, credentialDigest, webhookId, now } = input;
  db.insert(refusedWebhookCredentials)
    .values({ webhookId, credentialDigest })
    .onConflictDoNothing()
    .run();
  const refused = db
    .select()
    .from(destinations)
    .where(eq(destinations.webhookId, webhookId))
    .all()
    .filter((address) => identifyCredential(address) === credentialDigest)
    .map(({ id }) => id);
  if (refused.length > 0) {
    db.update(destinations)
      .set({ status: "refused" })
      .where(inArray(destinations.id, refused))
      .run();
    db.update(deliveries)
      .set({
        status: "failed",
        failedAt: now,
        failureCode: "webhook_refused",
        nextAttemptAt: null,
        leaseUntil: null,
      })
      .where(
        and(
          eq(deliveries.status, "pending"),
          inArray(deliveries.destinationId, refused),
        ),
      )
      .run();
  }
}
