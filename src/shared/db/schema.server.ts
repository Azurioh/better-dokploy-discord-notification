import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** Stores the configured Discord webhooks and their delivery state. */
export const destinations = sqliteTable(
  "destinations",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull().unique(),
    webhookId: text("webhook_id").notNull(),
    threadId: text("thread_id").notNull().default(""),
    tokenEncrypted: text("token_encrypted").notNull(),
    webhookName: text("webhook_name").notNull(),
    status: text({ enum: ["ok", "refused"] })
      .notNull()
      .default("ok"),
    lastSentAt: integer("last_sent_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("destinations_webhook_thread").on(
      table.webhookId,
      table.threadId,
    ),
    check("destinations_status", sql`${table.status} IN ('ok', 'refused')`),
  ],
);

/** Holds leases and pauses independently of mutable destination rows. */
export const webhookControls = sqliteTable("webhook_controls", {
  webhookId: text("webhook_id").primaryKey(),
  leaseUntil: integer("lease_until"),
  blockedUntil: integer("blocked_until"),
});

/** Records rejected credential generations without retaining the token. */
export const refusedWebhookCredentials = sqliteTable(
  "refused_webhook_credentials",
  {
    webhookId: text("webhook_id").notNull(),
    credentialDigest: text("credential_digest").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.webhookId, table.credentialDigest] }),
  ],
);

/** Stores the relay singleton. */
export const relayState = sqliteTable(
  "relay_state",
  {
    id: integer().primaryKey(),
    intakeSecretHash: text("intake_secret_hash").notNull(),
    intakeSecretEncrypted: text("intake_secret_encrypted").notNull(),
    passwordHash: text("password_hash").notNull(),
    defaultDestinationId: integer("default_destination_id").references(
      () => destinations.id,
      { onDelete: "restrict" },
    ),
    lastTickAt: integer("last_tick_at"),
    watchSince: integer("watch_since").notNull(),
    lastTestAt: integer("last_test_at"),
  },
  (table) => [check("relay_state_single_row", sql`${table.id} = 1`)],
);

/** Stores digests of owner sessions. */
export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").notNull().primaryKey(),
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

/** Stores failed and in-progress login attempts for throttling. */
export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    clientKey: text("client_key").notNull(),
    attemptedAt: integer("attempted_at").notNull(),
  },
  (table) => [
    index("login_attempts_client_time").on(table.clientKey, table.attemptedAt),
    index("login_attempts_time").on(table.attemptedAt),
  ],
);

/** Stores received and internally generated messages. */
export const messages = sqliteTable(
  "messages",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    origin: text({ enum: ["dokploy", "relay"] }).notNull(),
    rawBody: text("raw_body"),
    receivedAt: integer("received_at").notNull(),
    processedAt: integer("processed_at"),
    kind: text().notNull().default("unknown"),
    outcome: text(),
    project: text(),
    application: text(),
    environmentId: text("environment_id"),
    environmentName: text("environment_name"),
    server: text(),
    serviceId: text("service_id"),
    serviceType: text("service_type"),
    databaseType: text("database_type"),
    databaseName: text("database_name"),
    volume: text(),
    backupSizeBytes: integer("backup_size_bytes"),
    errorText: text("error_text"),
    buildLink: text("build_link"),
    detailMessage: text("detail_message"),
    seriesKey: text("series_key"),
    lateBackupOfId: integer("late_backup_of_id").references(
      (): AnySQLiteColumn => messages.id,
    ),
    situations: text().notNull().default("[]"),
  },
  (table) => [
    check("messages_origin", sql`${table.origin} IN ('dokploy', 'relay')`),
    index("messages_unprocessed")
      .on(table.id)
      .where(sql`${table.processedAt} IS NULL`),
    index("messages_series").on(table.seriesKey, table.id),
    uniqueIndex("messages_late_backup_observation").on(table.lateBackupOfId),
    index("messages_received").on(table.receivedAt),
  ],
);

/** Stores the latest name and project for each Dokploy environment. */
export const environments = sqliteTable("environments", {
  id: text().notNull().primaryKey(),
  name: text().notNull(),
  project: text(),
  updatedAt: integer("updated_at").notNull(),
});

/** Stores Discord users and roles available for mentions. */
export const people = sqliteTable(
  "people",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    kind: text({ enum: ["user", "role"] }).notNull(),
    name: text().notNull().unique(),
    discordId: text("discord_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("people_kind_discord_id").on(table.kind, table.discordId),
    check("people_kind", sql`${table.kind} IN ('user', 'role')`),
  ],
);

/** Stores rule conditions and message templates as configured by the owner. */
export const rules = sqliteTable("rules", {
  id: integer().primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  active: integer({ mode: "boolean" }).notNull(),
  events: text().notNull(),
  conditions: text().notNull(),
  mentionHere: integer("mention_here", { mode: "boolean" }).notNull(),
  mentionEveryone: integer("mention_everyone", { mode: "boolean" }).notNull(),
  contentTemplate: text("content_template").notNull(),
  titleTemplate: text("title_template").notNull(),
  keepDetails: integer("keep_details", { mode: "boolean" }).notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

/** Associates rules with Discord destinations. */
export const ruleDestinations = sqliteTable(
  "rule_destinations",
  {
    ruleId: integer("rule_id")
      .notNull()
      .references(() => rules.id, { onDelete: "cascade" }),
    destinationId: integer("destination_id")
      .notNull()
      .references(() => destinations.id, { onDelete: "restrict" }),
  },
  (table) => [primaryKey({ columns: [table.ruleId, table.destinationId] })],
);

/** Associates rules with people to mention. */
export const rulePeople = sqliteTable(
  "rule_people",
  {
    ruleId: integer("rule_id")
      .notNull()
      .references(() => rules.id, { onDelete: "cascade" }),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
  },
  (table) => [primaryKey({ columns: [table.ruleId, table.personId] })],
);

/** Stores queued and historical deliveries. */
export const deliveries = sqliteTable(
  "deliveries",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    messageId: integer("message_id")
      .notNull()
      .references(() => messages.id),
    ruleId: integer("rule_id").references(() => rules.id, {
      onDelete: "set null",
    }),
    ruleKey: text("rule_key").notNull(),
    ruleName: text("rule_name"),
    destinationId: integer("destination_id").references(() => destinations.id, {
      onDelete: "set null",
    }),
    destinationName: text("destination_name").notNull(),
    destinationWebhookId: text("destination_webhook_id").notNull(),
    destinationThreadId: text("destination_thread_id").notNull(),
    retryDestinationName: text("retry_destination_name"),
    retryWebhookId: text("retry_webhook_id"),
    retryThreadId: text("retry_thread_id"),
    payload: text().notNull(),
    status: text({ enum: ["pending", "sending", "sent", "failed"] }).notNull(),
    attempts: integer().notNull().default(0),
    nextAttemptAt: integer("next_attempt_at"),
    leaseUntil: integer("lease_until"),
    failureCode: text("failure_code"),
    discordMessageId: text("discord_message_id"),
    createdAt: integer("created_at").notNull(),
    sentAt: integer("sent_at"),
    failedAt: integer("failed_at"),
  },
  (table) => [
    uniqueIndex("deliveries_message_rule_destination").on(
      table.messageId,
      table.ruleKey,
      table.destinationId,
    ),
    index("deliveries_status_next_attempt").on(
      table.status,
      table.nextAttemptAt,
    ),
    check(
      "deliveries_status",
      sql`${table.status} IN ('pending', 'sending', 'sent', 'failed')`,
    ),
  ],
);
