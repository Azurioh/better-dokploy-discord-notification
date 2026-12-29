import {
  and,
  desc,
  eq,
  exists,
  gte,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import type {
  ActivityDelivery,
  ActivityDetail,
  ActivityEvent,
  ActivityReader,
  ActivitySelection,
  OriginalMessage,
  RecentFailures,
} from "@/features/activity/application/ports";
import type { RelayDatabase } from "@/shared/db/database.server";
import {
  deliveries,
  destinations,
  environments,
  messages,
  people,
  rules,
} from "@/shared/db/schema.server";
import { deliveryRecipientConfirmation } from "@/shared/discord/delivery-recipient.server";
import type { DiscordMessage } from "@/shared/discord/discord-message";
import { scrubWebhookAddresses as displayText } from "@/shared/discord/scrub-webhook-addresses";

import { RESTORE_ABANDONED } from "@/shared/domain/restore-abandoned";

const retrying = sql`${deliveries.status} in ('pending', 'sending') and ${deliveries.failedAt} is not null`;
const unresolved = or(eq(deliveries.status, "failed"), retrying);

const DISPLAY_LIMIT = 20_000;
const MAX_EMBEDS = 10;
const MAX_FIELDS_PER_EMBED = 25;
const embedSchema = z.object({
  title: z.string().optional(),
  color: z.number().optional(),
  description: z.string().optional(),
  fields: z
    .array(
      z.object({
        name: z.string(),
        value: z.string(),
        inline: z.boolean().optional(),
      }),
    )
    .optional(),
});
const payloadSchema = z.object({
  username: z.string().optional(),
  content: z.string().nullable().optional(),
  embeds: z.array(embedSchema),
});

const eventFields = {
  id: messages.id,
  kind: messages.kind,
  project: messages.project,
  application: sql<
    string | null
  >`coalesce(${messages.application}, ${messages.databaseName}, ${messages.volume})`.as(
    "activity_application",
  ),
  environment: sql<
    string | null
  >`coalesce(${messages.environmentName}, ${environments.name})`.as(
    "activity_environment",
  ),
  receivedAt: messages.receivedAt,
  processedAt: messages.processedAt,
};

function safeEvent(row: {
  id: number;
  kind: string;
  project: string | null;
  application: string | null;
  environment: string | null;
  receivedAt: number;
  processedAt: number | null;
}): ActivityEvent {
  return {
    id: row.id,
    kind: displayText(row.kind),
    project: row.project === null ? null : displayText(row.project),
    application: row.application === null ? null : displayText(row.application),
    environment: row.environment === null ? null : displayText(row.environment),
    receivedAt: row.receivedAt,
    processed: row.processedAt !== null,
  };
}

function previewPayload(input: {
  json: string;
  username: string;
}): DiscordMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(input.json);
  } catch {
    return null;
  }
  const parsed = payloadSchema.safeParse(value);
  if (!parsed.success) {
    return null;
  }
  const { username, content, embeds } = parsed.data;
  let remaining = DISPLAY_LIMIT;
  const clip = (text: string) => {
    const visible = displayText(text).slice(0, remaining);
    remaining -= visible.length;
    return visible;
  };
  return {
    username: clip(username ?? input.username),
    content: clip(content ?? ""),
    embeds: embeds
      .slice(0, MAX_EMBEDS)
      .map(({ title, color, description, fields }) => ({
        title: clip(title ?? ""),
        color: color ?? 0,
        ...(description === undefined
          ? {}
          : { description: clip(description) }),
        ...(fields === undefined
          ? {}
          : {
              fields: fields
                .slice(0, MAX_FIELDS_PER_EMBED)
                .map(({ name, value, inline }) => ({
                  name: clip(name),
                  value: clip(value),
                  inline: inline ?? false,
                })),
            }),
      })),
    allowed_mentions: { users: [], roles: [], parse: [] },
  };
}

function originalPreview(input: {
  origin: "dokploy" | "relay";
  rawBody: string | null;
}): OriginalMessage {
  if (input.origin === "relay") {
    return { kind: "relay" };
  }
  if (input.rawBody === null) {
    return { kind: "unavailable" };
  }
  const embed = previewPayload({ json: input.rawBody, username: "Dokploy" });
  if (embed && embed.embeds.length > 0) {
    return { kind: "embed", message: embed };
  }
  const text = displayText(input.rawBody);
  return {
    kind: "text",
    text: text.slice(0, DISPLAY_LIMIT),
    truncated: text.length > DISPLAY_LIMIT,
  };
}

/** Queries indexed SQLite history while projecting only public columns. */
export class DrizzleActivityReader implements ActivityReader {
  constructor(private readonly db: RelayDatabase["db"]) {}

  /** Builds the indexed page query, including counts for its selected messages. */
  pageQuery({ before, failuresOnly, limit }: ActivitySelection) {
    const failed = this.db
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(and(eq(deliveries.messageId, messages.id), unresolved));
    const page = this.db
      .select(eventFields)
      .from(messages)
      .leftJoin(environments, eq(environments.id, messages.environmentId))
      .where(
        and(
          before === null ? undefined : lt(messages.id, before),
          failuresOnly ? exists(failed) : undefined,
        ),
      )
      .orderBy(desc(messages.id))
      .limit(limit)
      .as("page");

    return this.db
      .select({
        id: page.id,
        kind: page.kind,
        project: page.project,
        application: page.application,
        environment: page.environment,
        receivedAt: page.receivedAt,
        processedAt: page.processedAt,
        sent: sql<number>`count(case when ${deliveries.status} = 'sent' then 1 end)`,
        sentChannels: sql<number>`count(distinct case when ${deliveries.status} = 'sent'
          then coalesce('id:' || ${deliveries.destinationId}, 'name:' || ${deliveries.destinationName}) end)`,
        failed: sql<number>`count(case when ${unresolved} then 1 end)`,
        pending: sql<number>`count(case when ${deliveries.status} in ('pending', 'sending') and ${deliveries.failedAt} is null then 1 end)`,
      })
      .from(page)
      .leftJoin(deliveries, eq(deliveries.messageId, page.id))
      .groupBy(page.id)
      .orderBy(desc(page.id));
  }

  /** Reads a descending cursor page and summarizes each message’s deliveries. */
  list(input: ActivitySelection) {
    return this.pageQuery(input)
      .all()
      .map(({ sent, sentChannels, failed, pending, ...row }) => ({
        ...safeEvent(row),
        counts: { sent, sentChannels, failed, pending },
      }));
  }

  /** Counts current failures in the requested time window. */
  recentFailures(since: number): RecentFailures {
    const row = this.db
      .select({
        count: sql<number>`count(*)`,
        messageId: deliveries.messageId,
        channel: sql<string>`coalesce(${deliveries.retryDestinationName}, ${deliveries.destinationName})`,
        failedAt: deliveries.failedAt,
        status: deliveries.status,
      })
      .from(deliveries)
      .where(
        or(
          and(
            eq(deliveries.status, "failed"),
            gte(deliveries.failedAt, since),
            or(
              isNull(deliveries.failureCode),
              ne(deliveries.failureCode, RESTORE_ABANDONED),
            ),
          ),
          retrying,
        ),
      )
      .get();
    if (row?.count === 1 && row.failedAt !== null) {
      return {
        count: 1,
        single: {
          messageId: row.messageId,
          channel: displayText(row.channel),
          failedAt: row.failedAt,
          retrying: row.status !== "failed",
        },
      };
    }
    return { count: row?.count ?? 0, single: null };
  }

  /** Finds an event and its safe delivery and intake projections in one snapshot. */
  findMessage(id: number): ActivityDetail | null {
    return this.db.transaction((tx) => {
      const row = tx
        .select({
          ...eventFields,
          origin: messages.origin,
          rawBody: messages.rawBody,
        })
        .from(messages)
        .leftJoin(environments, eq(environments.id, messages.environmentId))
        .where(eq(messages.id, id))
        .get();
      if (!row) {
        return null;
      }
      const rows = tx
        .select({
          id: deliveries.id,
          ruleKey: deliveries.ruleKey,
          ruleId: rules.id,
          ruleName: sql<
            string | null
          >`coalesce(${rules.name}, ${deliveries.ruleName})`,
          channel: deliveries.destinationName,
          retryChannel: deliveries.retryDestinationName,
          originalWebhookId: deliveries.destinationWebhookId,
          originalThreadId: deliveries.destinationThreadId,
          currentChannel: destinations.name,
          currentWebhookId: destinations.webhookId,
          currentThreadId: destinations.threadId,
          destinationStatus: destinations.status,
          status: deliveries.status,
          sentAt: deliveries.sentAt,
          failedAt: deliveries.failedAt,
          nextAttemptAt: deliveries.nextAttemptAt,
          failureCode: deliveries.failureCode,
          payload: deliveries.payload,
        })
        .from(deliveries)
        .leftJoin(rules, eq(rules.id, deliveries.ruleId))
        .leftJoin(destinations, eq(destinations.id, deliveries.destinationId))
        .where(eq(deliveries.messageId, id))
        .orderBy(deliveries.id)
        .all();
      const history: ActivityDelivery[] = rows.map((delivery) => {
        const { currentChannel, currentWebhookId, currentThreadId } = delivery;
        const resendRecipient =
          currentChannel !== null &&
          currentWebhookId !== null &&
          currentThreadId !== null &&
          (currentWebhookId !== delivery.originalWebhookId ||
            currentThreadId !== delivery.originalThreadId)
            ? {
                name: displayText(currentChannel),
                confirmation: deliveryRecipientConfirmation({
                  name: currentChannel,
                  webhookId: currentWebhookId,
                  threadId: currentThreadId,
                }),
              }
            : null;
        return {
          id: delivery.id,
          ruleKey: displayText(delivery.ruleKey),
          ruleId: delivery.ruleId,
          ruleName:
            delivery.ruleName === null ? null : displayText(delivery.ruleName),
          channel: displayText(delivery.channel),
          retryChannel:
            delivery.retryChannel === null
              ? null
              : displayText(delivery.retryChannel),
          resendRecipient,
          destinationStatus: delivery.destinationStatus,
          status: delivery.status,
          sentAt: delivery.sentAt,
          failedAt: delivery.failedAt,
          nextAttemptAt: delivery.nextAttemptAt,
          failureCode:
            delivery.failureCode === null
              ? null
              : displayText(delivery.failureCode),
          payload: previewPayload({
            json: delivery.payload,
            username: "Relais",
          }),
        };
      });
      const names = history.some(({ payload }) => payload !== null)
        ? tx
            .select({
              name: people.name,
              kind: people.kind,
              discordId: people.discordId,
            })
            .from(people)
            .all()
            .map((person) => ({ ...person, name: displayText(person.name) }))
        : [];
      return {
        people: names,
        event: safeEvent(row),
        deliveries: history,
        original: originalPreview(row),
      };
    });
  }
}
