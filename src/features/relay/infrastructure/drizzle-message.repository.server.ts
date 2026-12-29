import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  sql,
} from "drizzle-orm";
import type {
  BackupCandidate,
  MessageRepository,
  MessageTransaction,
  RoutingRule,
} from "@/features/relay/application/ports";
import type { RelayDatabase } from "@/shared/db/database.server";
import {
  deliveries,
  destinations,
  environments,
  messages,
  people,
  relayState,
  ruleDestinations,
  rulePeople,
  rules,
} from "@/shared/db/schema.server";
import { ruleSchema } from "@/shared/domain/rule";
import { InternalError } from "@/shared/errors/relay-error";

const IMMEDIATE = { behavior: "immediate" } as const;
const RELAY_ID = 1;
const SITUATION_HISTORY_SIZE = 3;
const BACKUP_KINDS = [
  "database_backup_success",
  "database_backup_failure",
  "volume_backup_success",
  "volume_backup_failure",
  "dokploy_backup_success",
  "dokploy_backup_failure",
];
const DEFAULT_RULE_KEY = "default";
type Transaction = Parameters<
  Parameters<RelayDatabase["db"]["transaction"]>[0]
>[0];

function decode(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

class DrizzleMessageTransaction implements MessageTransaction {
  constructor(private readonly tx: Transaction) {}

  findEnvironmentName(id: string): string | null {
    return (
      this.tx
        .select({ name: environments.name })
        .from(environments)
        .where(eq(environments.id, id))
        .get()?.name ?? null
    );
  }

  saveEnvironment(
    input: Parameters<MessageTransaction["saveEnvironment"]>[0],
  ): void {
    const { id, name, project, now } = input;
    const values = { name, project, updatedAt: now };
    this.tx
      .insert(environments)
      .values({ id, ...values })
      .onConflictDoUpdate({ target: environments.id, set: values })
      .run();
  }

  previousOutcomes(
    input: Parameters<MessageTransaction["previousOutcomes"]>[0],
  ) {
    const rows = this.tx
      .select({ outcome: messages.outcome })
      .from(messages)
      .where(
        and(
          eq(messages.seriesKey, input.seriesKey),
          lt(messages.id, input.beforeId),
          isNotNull(messages.processedAt),
          inArray(messages.outcome, ["success", "failure"]),
        ),
      )
      .orderBy(desc(messages.id))
      .limit(SITUATION_HISTORY_SIZE)
      .all();
    return rows.flatMap(({ outcome }) => {
      if (outcome === "success" || outcome === "failure") {
        return [outcome];
      }
      return [];
    });
  }

  getRules(): RoutingRule[] {
    const records = this.tx
      .select()
      .from(rules)
      .where(eq(rules.active, true))
      .orderBy(asc(rules.id))
      .all();
    const routing: RoutingRule[] = [];
    for (const record of records) {
      const targets = this.tx
        .select({ id: destinations.id, name: destinations.name })
        .from(ruleDestinations)
        .innerJoin(
          destinations,
          eq(ruleDestinations.destinationId, destinations.id),
        )
        .where(eq(ruleDestinations.ruleId, record.id))
        .orderBy(asc(destinations.id))
        .all();
      const mentions = this.tx
        .select({
          id: people.id,
          discordId: people.discordId,
          kind: people.kind,
        })
        .from(rulePeople)
        .innerJoin(people, eq(rulePeople.personId, people.id))
        .where(eq(rulePeople.ruleId, record.id))
        .orderBy(asc(people.id))
        .all();
      const parsed = ruleSchema.safeParse({
        ...record,
        events: decode(record.events),
        conditions: decode(record.conditions),
        destinationIds: targets.map(({ id }) => String(id)),
        personIds: mentions.map(({ id }) => String(id)),
      });
      if (parsed.success) {
        routing.push({
          id: record.id,
          rule: parsed.data,
          destinations: targets,
          people: mentions.map((person) => ({
            ...person,
            id: String(person.id),
          })),
        });
      }
    }
    return routing;
  }

  findDefaultDestination() {
    return (
      this.tx
        .select({ id: destinations.id, name: destinations.name })
        .from(relayState)
        .innerJoin(
          destinations,
          eq(relayState.defaultDestinationId, destinations.id),
        )
        .where(eq(relayState.id, RELAY_ID))
        .get() ?? null
    );
  }

  complete(input: Parameters<MessageTransaction["complete"]>[0]): void {
    const { id, event, seriesKey, deliveries: queued, now } = input;
    const { receivedAt, situations, ...fields } = event;
    const values = {
      ...fields,
      seriesKey,
      situations: JSON.stringify(situations),
      processedAt: now,
    };
    let messageId: number;
    if (id === null) {
      messageId = this.tx
        .insert(messages)
        .values({
          ...values,
          origin: "relay",
          lateBackupOfId: input.lateBackupOfId,
          receivedAt: receivedAt.getTime(),
        })
        .returning({ id: messages.id })
        .get().id;
    } else {
      this.tx.update(messages).set(values).where(eq(messages.id, id)).run();
      messageId = id;
    }
    for (const { ruleId, ruleName, destination, payload } of queued) {
      const address = this.tx
        .select({
          webhookId: destinations.webhookId,
          threadId: destinations.threadId,
        })
        .from(destinations)
        .where(eq(destinations.id, destination.id))
        .get();
      if (!address) {
        throw new InternalError();
      }
      this.tx
        .insert(deliveries)
        .values({
          messageId,
          ruleId,
          ruleName,
          ruleKey: ruleId === null ? DEFAULT_RULE_KEY : String(ruleId),
          destinationId: destination.id,
          destinationName: destination.name,
          destinationWebhookId: address.webhookId,
          destinationThreadId: address.threadId,
          payload: JSON.stringify(payload),
          status: payload ? "pending" : "failed",
          createdAt: now,
          nextAttemptAt: payload ? now : null,
          failedAt: payload ? null : now,
          failureCode: payload ? null : "rule_mentions_over_limit",
        })
        .onConflictDoNothing({
          target: [
            deliveries.messageId,
            deliveries.ruleKey,
            deliveries.destinationId,
          ],
        })
        .run();
    }
  }
}

function findBackupSeries(input: {
  tx: Transaction;
  toDate: (timestamp: number) => Date;
}): BackupCandidate[] {
  const { tx, toDate } = input;
  const rows = tx
    .select({
      latest: messages,
      previous: sql<number | null>`(
      SELECT previous.received_at FROM messages AS previous
      WHERE previous.series_key = messages.series_key AND previous.id < messages.id
        AND previous.kind IN ${BACKUP_KINDS}
      ORDER BY previous.id DESC LIMIT 1
    )`,
    })
    .from(messages)
    .where(
      and(
        inArray(messages.kind, BACKUP_KINDS),
        isNotNull(messages.seriesKey),
        sql`NOT EXISTS (
      SELECT 1 FROM messages AS newer
      WHERE newer.series_key = ${messages.seriesKey} AND newer.id > ${messages.id}
        AND newer.kind IN ${BACKUP_KINDS}
    )`,
        sql`NOT EXISTS (
      SELECT 1 FROM messages AS alert WHERE alert.late_backup_of_id = ${messages.id}
    )`,
      ),
    )
    .all();

  const series: BackupCandidate[] = [];
  for (const { latest, previous } of rows) {
    if (latest.seriesKey === null || previous === null) {
      continue;
    }
    const lastReceivedAt = toDate(latest.receivedAt);
    series.push({
      observationId: latest.id,
      seriesKey: latest.seriesKey,
      lastReceivedAt,
      previousReceivedAt: toDate(previous),
      lastAlertAt: null,
      event: {
        project: latest.project,
        application: latest.application,
        environmentId: latest.environmentId,
        environmentName: latest.environmentName,
        server: latest.server,
        serviceId: latest.serviceId,
        serviceType: latest.serviceType,
        databaseType: latest.databaseType,
        databaseName: latest.databaseName,
        volume: latest.volume,
        backupSizeBytes: latest.backupSizeBytes,
      },
    });
  }
  return series;
}

/** Serializes consumption and backup alert creation across SQLite connections. */
export class DrizzleMessageRepository implements MessageRepository {
  constructor(
    private readonly dependencies: {
      db: RelayDatabase["db"];
      toDate: (timestamp: number) => Date;
    },
  ) {}

  /** Resolves the oldest waiting record while holding the SQLite write lock. */
  processNext(run: Parameters<MessageRepository["processNext"]>[0]): boolean {
    const { db } = this.dependencies;
    if (
      !db
        .select({ id: messages.id })
        .from(messages)
        .where(isNull(messages.processedAt))
        .limit(1)
        .get()
    ) {
      return false;
    }
    return db.transaction((tx) => {
      const message = tx
        .select({
          id: messages.id,
          rawBody: messages.rawBody,
          receivedAt: messages.receivedAt,
        })
        .from(messages)
        .where(isNull(messages.processedAt))
        .orderBy(asc(messages.id))
        .limit(1)
        .get();
      if (!message) {
        return false;
      }
      run(message, new DrizzleMessageTransaction(tx));
      return true;
    }, IMMEDIATE);
  }

  /** Advances the persisted watch and evaluates silence in one write transaction. */
  watch(input: Parameters<MessageRepository["watch"]>[0]): number | null {
    const { now, outageAfterMs, evaluate } = input;
    const { db, toDate } = this.dependencies;
    return db.transaction((tx) => {
      const state = tx
        .select({
          lastTickAt: relayState.lastTickAt,
          watchSince: relayState.watchSince,
        })
        .from(relayState)
        .where(eq(relayState.id, RELAY_ID))
        .get();
      if (!state) {
        throw new InternalError();
      }
      const lastTickAt = state.lastTickAt ?? now;
      const watchSince =
        state.lastTickAt === null ||
        now - lastTickAt > outageAfterMs ||
        state.watchSince > now
          ? now
          : state.watchSince;
      tx.update(relayState)
        .set({ lastTickAt: now, watchSince })
        .where(eq(relayState.id, RELAY_ID))
        .run();
      const throughId =
        input.throughId ??
        tx
          .select({ id: messages.id })
          .from(messages)
          .where(isNull(messages.processedAt))
          .orderBy(desc(messages.id))
          .limit(1)
          .get()?.id ??
        null;
      if (
        throughId !== null &&
        tx
          .select({ id: messages.id })
          .from(messages)
          .where(and(isNull(messages.processedAt), lte(messages.id, throughId)))
          .limit(1)
          .get()
      ) {
        return throughId;
      }
      evaluate({
        series: findBackupSeries({ tx, toDate }),
        watchSince: toDate(watchSince),
        transaction: new DrizzleMessageTransaction(tx),
      });
      return null;
    }, IMMEDIATE);
  }
}
