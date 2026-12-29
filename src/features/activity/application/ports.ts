import type {
  DeliveryCounts,
  DeliverySummary,
} from "@/features/activity/domain/delivery-summary";
import type {
  DiscordMentionName,
  DiscordMessage,
} from "@/shared/discord/discord-message";

/** Safe information about an event available to both activity screens. */
export type ActivityEvent = {
  id: number;
  kind: string;
  project: string | null;
  application: string | null;
  environment: string | null;
  receivedAt: number;
  processed: boolean;
};

/** A list entry with its current delivery result. */
export type ActivityEntry = ActivityEvent & { result: DeliverySummary };

/** Recent failures are counted per attempted delivery. */
export type RecentFailures =
  | { count: number; single: null }
  | {
      count: 1;
      single: {
        messageId: number;
        channel: string;
        failedAt: number;
        retrying: boolean;
      };
    };

/** The validated, credential-redacted display representation of the intake. */
export type OriginalMessage =
  | { kind: "relay" }
  | { kind: "unavailable" }
  | { kind: "embed"; message: DiscordMessage }
  | { kind: "text"; text: string; truncated: boolean };

/** Public information about a delivery and its stored payload. */
export type ActivityDelivery = {
  id: number;
  ruleKey: string;
  ruleId: number | null;
  ruleName: string | null;
  channel: string;
  retryChannel: string | null;
  resendRecipient: { name: string; confirmation: string } | null;
  destinationStatus: "ok" | "refused" | null;
  status: "pending" | "sending" | "sent" | "failed";
  sentAt: number | null;
  failedAt: number | null;
  nextAttemptAt: number | null;
  failureCode: string | null;
  payload: DiscordMessage | null;
};

/** Read model for a message detail. */
export type ActivityDetail = {
  event: ActivityEvent;
  deliveries: ActivityDelivery[];
  original: OriginalMessage;
  people: readonly DiscordMentionName[];
};

/** Selection passed to the history reader. */
export type ActivitySelection = {
  failuresOnly: boolean;
  before: number | null;
  limit: number;
};

/** Loads public history projections from the persistence layer. */
export interface ActivityReader {
  list(
    input: ActivitySelection,
  ): (ActivityEvent & { counts: DeliveryCounts })[];
  recentFailures(since: number): RecentFailures;
  findMessage(id: number): ActivityDetail | null;
}
