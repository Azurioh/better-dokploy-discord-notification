import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type {
  DeliveryClaim,
  DeliveryRepository,
  DeliveryResult,
} from "@/features/relay/application/ports";
import { ResendError } from "@/features/relay/domain/errors";
import type { RelayDatabase } from "@/shared/db/database.server";
import { deliveries, destinations } from "@/shared/db/schema.server";
import { deliveryRecipientConfirmation } from "@/shared/discord/delivery-recipient.server";
import {
  blockWebhook,
  globalWebhookHold,
  type IdentifyCredential,
  leaseWebhook,
  refuseWebhookCredential,
  releaseWebhook,
} from "@/shared/discord/drizzle-webhook-control.server";
import { RESTORE_ABANDONED } from "@/shared/domain/restore-abandoned";

const IMMEDIATE = { behavior: "immediate" } as const;
const PENDING = "pending";
const SENDING = "sending";
const RATE_LIMITED = "rate_limited";
const FAILED = "failed";
const REFUSED = "refused";
type Transaction = Parameters<
  Parameters<RelayDatabase["db"]["transaction"]>[0]
>[0];
type DeliveryUpdate = Partial<typeof deliveries.$inferInsert>;
function failWaiting(input: {
  tx: Transaction;
  code: string;
  now: number;
  condition: ReturnType<typeof sql>;
}): void {
  const { tx, code, now, condition } = input;
  tx.update(deliveries)
    .set({
      status: FAILED,
      failedAt: now,
      failureCode: code,
      nextAttemptAt: null,
      leaseUntil: null,
    })
    .where(and(eq(deliveries.status, PENDING), condition))
    .run();
}

function cleanQueue(input: {
  tx: Transaction;
  now: number;
  maxRateLimitAgeMs: number;
}): void {
  const { tx, now, maxRateLimitAgeMs } = input;
  tx.update(deliveries)
    .set({
      status: FAILED,
      failedAt: now,
      failureCode: "uncertain",
      nextAttemptAt: null,
      leaseUntil: null,
    })
    .where(and(eq(deliveries.status, SENDING), lte(deliveries.leaseUntil, now)))
    .run();
  failWaiting({
    now,
    tx,
    code: "destination_deleted",
    condition: isNull(deliveries.destinationId),
  });
  failWaiting({
    now,
    tx,
    code: "recipient_changed",
    condition: sql`EXISTS (
      SELECT 1 FROM destinations
      WHERE ${destinations.id} = ${deliveries.destinationId} AND (
        ${destinations.webhookId} <> coalesce(${deliveries.retryWebhookId}, ${deliveries.destinationWebhookId})
        OR ${destinations.threadId} <> coalesce(${deliveries.retryThreadId}, ${deliveries.destinationThreadId})
      )
    )`,
  });
  failWaiting({
    now,
    tx,
    code: "webhook_refused",
    condition: sql`${deliveries.destinationId} IN (
    SELECT id FROM destinations WHERE status = ${REFUSED}
  )`,
  });
  failWaiting({
    now,
    tx,
    code: "expired",
    condition: sql`
    ${deliveries.failureCode} = ${RATE_LIMITED} AND ${deliveries.createdAt} <= ${now - maxRateLimitAgeMs}
  `,
  });
}

function updateForResult(input: {
  claim: DeliveryClaim;
  result: DeliveryResult;
  now: number;
  maxRateLimitAgeMs: number;
}): DeliveryUpdate {
  const { claim, result, now, maxRateLimitAgeMs } = input;
  const attempts = claim.attempts + 1;
  switch (result.status) {
    case "sent":
      return {
        status: "sent",
        discordMessageId: result.discordMessageId,
        sentAt: now,
        failedAt: null,
        attempts,
        failureCode: null,
      };
    case "retry":
      return {
        status: PENDING,
        failureCode: result.code,
        nextAttemptAt: result.nextAttemptAt,
        attempts,
      };
    case "rate_limited": {
      const expiration = claim.createdAt + maxRateLimitAgeMs;
      return now >= expiration
        ? { status: FAILED, failedAt: now, failureCode: "expired" }
        : {
            status: PENDING,
            failureCode: RATE_LIMITED,
            nextAttemptAt: Math.min(result.blockedUntil, expiration),
          };
    }
    case "failed":
      return {
        status: FAILED,
        failedAt: now,
        failureCode: result.code,
        attempts: result.countAttempt ? attempts : claim.attempts,
      };
  }
}

function applyDestinationResult(input: {
  tx: Transaction;
  claim: DeliveryClaim;
  result: DeliveryResult;
  now: number;
  identifyCredential: IdentifyCredential;
}): void {
  const { tx, claim, result, now, identifyCredential } = input;
  const sameAddress = and(
    eq(destinations.id, claim.destinationId),
    eq(destinations.tokenEncrypted, claim.tokenEncrypted),
  );
  switch (result.status) {
    case "sent":
      tx.update(destinations).set({ lastSentAt: now }).where(sameAddress).run();
      if (result.blockedUntil !== null) {
        blockWebhook({
          db: tx,
          until: result.blockedUntil,
          webhookId: claim.webhookId,
        });
      }
      break;
    case "rate_limited":
      blockWebhook({
        db: tx,
        until: result.blockedUntil,
        webhookId: result.global ? undefined : claim.webhookId,
      });
      break;
    case "failed":
      if (result.refused) {
        const credentialDigest = identifyCredential(claim);
        if (credentialDigest !== null) {
          refuseWebhookCredential({
            db: tx,
            identifyCredential,
            webhookId: claim.webhookId,
            credentialDigest,
            now,
          });
        }
      }
      break;
    case "retry":
      break;
  }
}

/** Coordinates the delivery queue and webhook limits through SQLite write locks. */
export class DrizzleDeliveryRepository implements DeliveryRepository {
  constructor(
    private readonly db: RelayDatabase["db"],
    private readonly identifyCredential: IdentifyCredential,
  ) {}

  /** Claims the oldest sendable delivery per webhook up to the shared capacity. */
  claim(input: Parameters<DeliveryRepository["claim"]>[0]): DeliveryClaim[] {
    const { now, leaseMs, parallel, maxRateLimitAgeMs } = input;
    if (
      !this.db
        .select({ id: deliveries.id })
        .from(deliveries)
        .where(inArray(deliveries.status, [PENDING, SENDING]))
        .limit(1)
        .get()
    ) {
      return [];
    }
    return this.db.transaction((tx) => {
      cleanQueue({ tx, now, maxRateLimitAgeMs });
      if (globalWebhookHold(tx) > now) {
        return [];
      }
      const inFlight =
        tx
          .select({ total: sql<number>`count(*)` })
          .from(deliveries)
          .where(eq(deliveries.status, SENDING))
          .get()?.total ?? 0;
      const capacity = parallel - inFlight;
      if (capacity <= 0) {
        return [];
      }
      const candidates = tx
        .select({
          id: deliveries.id,
          webhookId: destinations.webhookId,
          createdAt: deliveries.createdAt,
          destinationId: sql<number>`${destinations.id}`.as("destination_id"),
          threadId: destinations.threadId,
          tokenEncrypted: destinations.tokenEncrypted,
          attempts: deliveries.attempts,
          payload: deliveries.payload,
          position: sql<number>`row_number() over (
          partition by ${destinations.webhookId} order by ${deliveries.createdAt}, ${deliveries.id}
        )`.as("position"),
        })
        .from(deliveries)
        .innerJoin(destinations, eq(deliveries.destinationId, destinations.id))
        .where(
          and(
            eq(deliveries.status, PENDING),
            or(
              isNull(deliveries.nextAttemptAt),
              lte(deliveries.nextAttemptAt, now),
            ),
            sql`NOT EXISTS (
            SELECT 1 FROM webhook_controls AS control
            WHERE control.webhook_id = ${destinations.webhookId} AND (control.lease_until > ${now} OR control.blocked_until > ${now})
          )`,
          ),
        )
        .as("candidates");
      const next = tx
        .select()
        .from(candidates)
        .where(eq(candidates.position, 1))
        .orderBy(asc(candidates.createdAt), asc(candidates.id))
        .limit(capacity)
        .all();
      const claims: DeliveryClaim[] = [];
      const leaseUntil = now + leaseMs;
      for (const { position: _position, ...candidate } of next) {
        const updated = tx
          .update(deliveries)
          .set({ status: SENDING, leaseUntil })
          .where(
            and(
              eq(deliveries.id, candidate.id),
              eq(deliveries.status, PENDING),
            ),
          )
          .run();
        if (updated.changes === 1) {
          leaseWebhook({ db: tx, webhookId: candidate.webhookId, leaseUntil });
          claims.push({ ...candidate, leaseUntil });
        }
      }
      return claims;
    }, IMMEDIATE);
  }

  /** Records a result only while the matching lease is still current. */
  finish(input: Parameters<DeliveryRepository["finish"]>[0]): void {
    const { claim, result, now } = input;
    this.db.transaction((tx) => {
      const changed = tx
        .update(deliveries)
        .set({
          nextAttemptAt: null,
          leaseUntil: null,
          ...updateForResult(input),
        })
        .where(
          and(
            eq(deliveries.id, claim.id),
            eq(deliveries.status, SENDING),
            eq(deliveries.leaseUntil, claim.leaseUntil),
          ),
        )
        .run();
      if (changed.changes === 1) {
        releaseWebhook({
          db: tx,
          webhookId: claim.webhookId,
          leaseUntil: claim.leaseUntil,
        });
        applyDestinationResult({
          tx,
          claim,
          result,
          now,
          identifyCredential: this.identifyCredential,
        });
      }
    }, IMMEDIATE);
  }

  /** Atomically returns a failed delivery to pending with its payload intact. */
  resend(input: Parameters<DeliveryRepository["resend"]>[0]): void {
    const { id, now, recipientConfirmation } = input;
    this.db.transaction((tx) => {
      const row = tx
        .select({
          status: deliveries.status,
          failureCode: deliveries.failureCode,
          addressStatus: destinations.status,
          currentName: destinations.name,
          currentWebhookId: destinations.webhookId,
          currentThreadId: destinations.threadId,
          originalWebhookId: deliveries.destinationWebhookId,
          originalThreadId: deliveries.destinationThreadId,
        })
        .from(deliveries)
        .leftJoin(destinations, eq(deliveries.destinationId, destinations.id))
        .where(eq(deliveries.id, id))
        .get();
      if (!row) {
        throw new ResendError("delivery_not_found");
      }
      if (
        row.status !== FAILED ||
        row.failureCode === "rule_mentions_over_limit" ||
        row.failureCode === RESTORE_ABANDONED
      ) {
        throw new ResendError("delivery_not_failed");
      }
      if (
        row.currentName === null ||
        row.currentWebhookId === null ||
        row.currentThreadId === null
      ) {
        throw new ResendError("destination_deleted");
      }
      if (row.addressStatus === REFUSED) {
        throw new ResendError("webhook_refused");
      }
      const recipientChanged =
        row.originalWebhookId !== row.currentWebhookId ||
        row.originalThreadId !== row.currentThreadId;
      if (
        (recipientChanged || recipientConfirmation !== undefined) &&
        recipientConfirmation !==
          deliveryRecipientConfirmation({
            name: row.currentName,
            webhookId: row.currentWebhookId,
            threadId: row.currentThreadId,
          })
      ) {
        throw new ResendError("recipient_confirmation_required");
      }
      const changed = tx
        .update(deliveries)
        .set({
          retryDestinationName: recipientChanged ? row.currentName : null,
          retryWebhookId: recipientChanged ? row.currentWebhookId : null,
          retryThreadId: recipientChanged ? row.currentThreadId : null,
          status: PENDING,
          attempts: 0,
          nextAttemptAt: now,
          leaseUntil: null,
          failureCode: null,
        })
        .where(and(eq(deliveries.id, id), eq(deliveries.status, FAILED)))
        .run();
      if (changed.changes !== 1) {
        throw new ResendError("delivery_not_failed");
      }
    }, IMMEDIATE);
  }
}
