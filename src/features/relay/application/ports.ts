import type {
  DiscordMessage,
  DiscordPerson,
} from "@/shared/discord/discord-message";
import type { EventOutcome, RelayEvent } from "@/shared/domain/dokploy-event";
import type { Rule } from "@/shared/domain/rule";

/** A command to freeze a Discord payload against its rule and destination. */
export type QueuedDelivery = {
  ruleId: number | null;
  ruleName: string | null;
  destination: RoutingDestination;
  payload: DiscordMessage | null;
};

/** The destination data needed for routing. */
export type RoutingDestination = { id: number; name: string };

/** A stored rule with its matching configuration and resolved links. */
export type RoutingRule = {
  id: number;
  rule: Rule;
  destinations: RoutingDestination[];
  people: DiscordPerson[];
};

/** A transaction-scoped view of routing and message history. */
export interface MessageTransaction {
  findEnvironmentName(id: string): string | null;
  saveEnvironment(input: {
    id: string;
    name: string;
    project: string | null;
    now: number;
  }): void;
  previousOutcomes(input: {
    seriesKey: string;
    beforeId: number;
  }): EventOutcome[];
  getRules(): RoutingRule[];
  findDefaultDestination(): RoutingDestination | null;
  complete(
    input: {
      event: RelayEvent;
      seriesKey: string | null;
      deliveries: QueuedDelivery[];
      now: number;
    } & ({ id: number } | { id: null; lateBackupOfId: number }),
  ): void;
}

/** A stored notification waiting to be evaluated. */
export type WaitingMessage = {
  id: number;
  rawBody: string | null;
  receivedAt: number;
};

/** The latest two receipts for a backup series and its current silence. */
export type BackupCandidate = {
  observationId: number;
  seriesKey: string;
  event: Pick<
    RelayEvent,
    | "project"
    | "application"
    | "environmentId"
    | "environmentName"
    | "server"
    | "serviceId"
    | "serviceType"
    | "databaseType"
    | "databaseName"
    | "volume"
    | "backupSizeBytes"
  >;
  lastReceivedAt: Date;
  previousReceivedAt: Date;
  lastAlertAt: null;
};

/** Persists message processing and the backup watch under a write transaction. */
export interface MessageRepository {
  processNext(
    run: (message: WaitingMessage, transaction: MessageTransaction) => void,
  ): boolean;
  watch(input: {
    now: number;
    outageAfterMs: number;
    throughId: number | null;
    evaluate: (input: {
      series: BackupCandidate[];
      watchSince: Date;
      transaction: MessageTransaction;
    }) => void;
  }): number | null;
}

/** An active delivery lease and the address that was selected for it. */
export type DeliveryClaim = {
  id: number;
  destinationId: number;
  webhookId: string;
  threadId: string;
  tokenEncrypted: string;
  leaseUntil: number;
  createdAt: number;
  attempts: number;
  payload: string;
};

/** The atomic state transition after making a delivery attempt. */
export type DeliveryResult =
  | { status: "sent"; discordMessageId: string; blockedUntil: number | null }
  | { status: "retry"; code: string; nextAttemptAt: number }
  | { status: "rate_limited"; blockedUntil: number; global: boolean }
  | {
      status: "failed";
      code: string;
      refused?: boolean;
      countAttempt?: boolean;
    };

/** Claims deliveries, records results, and queues explicit resends. */
export interface DeliveryRepository {
  claim(input: {
    now: number;
    leaseMs: number;
    parallel: number;
    maxRateLimitAgeMs: number;
  }): DeliveryClaim[];
  finish(input: {
    claim: DeliveryClaim;
    result: DeliveryResult;
    now: number;
    maxRateLimitAgeMs: number;
  }): void;
  resend(input: {
    id: number;
    now: number;
    recipientConfirmation?: string;
  }): void;
}
