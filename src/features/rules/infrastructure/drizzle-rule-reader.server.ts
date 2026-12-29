import { and, asc, desc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type {
  RuleMessage,
  RuleReader,
  SavedRule,
} from "@/features/rules/application/ports";
import type { RelayDatabase } from "@/shared/db/database.server";
import {
  destinations,
  environments,
  messages,
  people,
  relayState,
  ruleDestinations,
  rulePeople,
  rules,
} from "@/shared/db/schema.server";
import { publicRelayEvent } from "@/shared/discord/public-relay-event";
import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";
import { RULE_EVENTS, ruleSchema } from "@/shared/domain/rule";

const RELAY_ID = 1;
const RECENT_LIMIT = 10;
const SITUATIONS = z.enum([
  "back_to_normal",
  "repeated_failures",
  "late_backup",
]);
const KINDS = z.enum([...RULE_EVENTS, "server_threshold", "unknown"]);
const OUTCOME = z.enum(["success", "failure"]);
const PREVIEW_ORDER = [desc(messages.receivedAt), desc(messages.id)] as const;
const MESSAGE_FIELDS = {
  id: messages.id,
  kind: messages.kind,
  outcome: messages.outcome,
  situations: messages.situations,
  project: messages.project,
  application: messages.application,
  environmentId: messages.environmentId,
  environmentName: messages.environmentName,
  server: messages.server,
  serviceId: messages.serviceId,
  serviceType: messages.serviceType,
  databaseType: messages.databaseType,
  databaseName: messages.databaseName,
  volume: messages.volume,
  backupSizeBytes: messages.backupSizeBytes,
  errorText: messages.errorText,
  buildLink: messages.buildLink,
  detailMessage: messages.detailMessage,
  receivedAt: messages.receivedAt,
};

function decode(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** Reads rule links and normalized history from SQLite. */
export class DrizzleRuleReader implements RuleReader {
  constructor(
    private readonly dependencies: {
      db: RelayDatabase["db"];
      toDate: (timestamp: number) => Date;
    },
  ) {}

  /** Reads all saved rules in creation order. */
  listRules(): SavedRule[] {
    const { db } = this.dependencies;
    return db.transaction((tx) => {
      const targets = tx
        .select()
        .from(ruleDestinations)
        .orderBy(asc(ruleDestinations.destinationId))
        .all();
      const mentions = tx
        .select()
        .from(rulePeople)
        .orderBy(asc(rulePeople.personId))
        .all();
      const result: SavedRule[] = [];
      for (const { id, ...record } of tx
        .select()
        .from(rules)
        .orderBy(asc(rules.id))
        .all()) {
        const rule = ruleSchema.safeParse({
          ...record,
          events: decode(record.events),
          conditions: decode(record.conditions),
          destinationIds: targets
            .filter((link) => link.ruleId === id)
            .map((link) => String(link.destinationId)),
          personIds: mentions
            .filter((link) => link.ruleId === id)
            .map((link) => String(link.personId)),
        });
        if (rule.success) {
          const { name, titleTemplate, contentTemplate, conditions } =
            rule.data;
          result.push({
            id,
            rule: {
              ...rule.data,
              name: scrubWebhookAddresses(name),
              titleTemplate: scrubWebhookAddresses(titleTemplate),
              contentTemplate: scrubWebhookAddresses(contentTemplate),
              conditions: conditions.map((condition) =>
                condition.field !== "backupSize" && condition.field !== "time"
                  ? {
                      ...condition,
                      value: scrubWebhookAddresses(condition.value),
                    }
                  : condition,
              ),
            },
          });
        }
      }
      return result;
    });
  }

  /** Finds an editable saved rule. */
  findRule(id: number): SavedRule | null {
    return this.listRules().find((record) => record.id === id) ?? null;
  }

  /** Lists destination labels without the webhook data. */
  listDestinations() {
    return this.dependencies.db
      .select({ id: destinations.id, name: destinations.name })
      .from(destinations)
      .orderBy(asc(destinations.id))
      .all()
      .map(({ id, name }) => ({ id, name: scrubWebhookAddresses(name) }));
  }

  /** Lists public Discord mention data. */
  listPeople() {
    return this.dependencies.db
      .select({
        id: people.id,
        name: people.name,
        kind: people.kind,
        discordId: people.discordId,
      })
      .from(people)
      .orderBy(asc(people.id))
      .all()
      .map(({ id, ...person }) => ({
        ...person,
        id: String(id),
        name: scrubWebhookAddresses(person.name),
      }));
  }

  /** Finds the currently configured fallback. */
  findDefaultDestination(): number | null {
    return (
      this.dependencies.db
        .select({ id: relayState.defaultDestinationId })
        .from(relayState)
        .where(eq(relayState.id, RELAY_ID))
        .get()?.id ?? null
    );
  }

  /** Reads the last ten processed Dokploy messages, excluding test messages. */
  recentMessages(): RuleMessage[] {
    const rows = this.dependencies.db
      .select(MESSAGE_FIELDS)
      .from(messages)
      .where(
        and(
          eq(messages.origin, "dokploy"),
          isNotNull(messages.processedAt),
          ne(messages.kind, "test"),
        ),
      )
      .orderBy(...PREVIEW_ORDER)
      .limit(RECENT_LIMIT)
      .all();
    return rows.map((row) => this.toMessage(row));
  }

  /** Reads the newest real sample for each available event or situation. */
  previewMessages(): RuleMessage[] {
    const samples = new Map<number, RuleMessage>();
    for (const event of RULE_EVENTS) {
      const selection = SITUATIONS.safeParse(event).success
        ? sql`(${messages.kind} = ${event} OR EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(${messages.situations}) THEN ${messages.situations} ELSE '[]' END) WHERE value = ${event}))`
        : eq(messages.kind, event);
      const row = this.dependencies.db
        .select(MESSAGE_FIELDS)
        .from(messages)
        .where(and(isNotNull(messages.processedAt), selection))
        .orderBy(...PREVIEW_ORDER)
        .limit(1)
        .get();
      if (row && !samples.has(row.id)) {
        samples.set(row.id, this.toMessage(row));
      }
    }
    return [...samples.values()].sort(
      (a, b) =>
        b.event.receivedAt.getTime() - a.event.receivedAt.getTime() ||
        b.id - a.id,
    );
  }

  /** Reads a processed preview example, excluding connection tests. */
  findPreviewMessage(id: number): RuleMessage | null {
    const row = this.dependencies.db
      .select(MESSAGE_FIELDS)
      .from(messages)
      .where(
        and(
          eq(messages.id, id),
          isNotNull(messages.processedAt),
          ne(messages.kind, "test"),
        ),
      )
      .get();
    return row ? this.toMessage(row) : null;
  }

  /** Lists distinct conditions learned from past notifications. */
  conditionChoices() {
    const { db } = this.dependencies;
    const projectRows = db
      .selectDistinct({ value: messages.project })
      .from(messages)
      .where(
        and(
          eq(messages.origin, "dokploy"),
          isNotNull(messages.processedAt),
          isNotNull(messages.project),
        ),
      )
      .orderBy(asc(messages.project))
      .all();
    const environmentRows = db
      .selectDistinct({ value: environments.name })
      .from(environments)
      .orderBy(asc(environments.name))
      .all();
    return {
      projects: projectRows.flatMap(({ value }) =>
        value ? [scrubWebhookAddresses(value)] : [],
      ),
      environments: environmentRows.map(({ value }) =>
        scrubWebhookAddresses(value),
      ),
    };
  }

  private toMessage(
    row: Pick<typeof messages.$inferSelect, keyof typeof MESSAGE_FIELDS>,
  ): RuleMessage {
    const { id, receivedAt, kind, outcome, situations, ...fields } = row;
    const parsedKind = KINDS.safeParse(kind).data;
    return {
      id,
      event: publicRelayEvent({
        ...fields,
        kind:
          parsedKind === "back_to_normal" || parsedKind === "repeated_failures"
            ? "unknown"
            : (parsedKind ?? "unknown"),
        outcome: OUTCOME.safeParse(outcome).data ?? null,
        situations:
          z.array(SITUATIONS).safeParse(decode(situations)).data ?? [],
        receivedAt: this.dependencies.toDate(receivedAt),
      }),
    };
  }
}
