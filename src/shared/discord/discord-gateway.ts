import type { DiscordMessage } from "@/shared/discord/discord-message";
import type { WebhookAddress } from "@/shared/discord/webhook-address";

/** Identifies a delivery failure without retaining a request or response. */
export type FailureCode =
  | "sending_paused"
  | "webhook_refused"
  | "access_denied"
  | "invalid_message"
  | "thread_required"
  | "thread_invalid"
  | "request_rejected"
  | "rate_limited"
  | "discord_unavailable"
  | "delivery_uncertain"
  | "invalid_webhook_address";

type FailedResult =
  | { status: "rate_limited"; retryAfterMs: number; global: boolean }
  | {
      status: "refused" | "rejected" | "unavailable" | "uncertain";
      code: FailureCode;
    };

/** Represents the result of fetching webhook metadata. */
export type InspectResult =
  { status: "inspected"; name: string; resumeAfterMs?: number } | FailedResult;

/** Represents the confirmed or failed outcome of executing a webhook. */
export type SendResult =
  | { status: "sent"; discordMessageId: string; resumeAfterMs: number | null }
  | FailedResult;

/** Provides the only outbound operations supported by the relay. */
export interface DiscordGateway {
  inspect(address: WebhookAddress): Promise<InspectResult>;
  send(params: {
    address: WebhookAddress;
    message: DiscordMessage;
  }): Promise<SendResult>;
}
