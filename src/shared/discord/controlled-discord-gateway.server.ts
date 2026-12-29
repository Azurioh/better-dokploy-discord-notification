import type { RelayDatabase } from "@/shared/db/database.server";
import type {
  DiscordGateway,
  InspectResult,
  SendResult,
} from "@/shared/discord/discord-gateway";
import {
  blockWebhook,
  type IdentifyCredential,
  isRefusedCredential,
  leaseWebhook,
  refuseWebhookCredential,
  releaseWebhook,
  webhookHold,
} from "@/shared/discord/drizzle-webhook-control.server";
import type { WebhookAddress } from "@/shared/discord/webhook-address";
import type { Clock } from "@/shared/providers/clock";
import { hashToken } from "@/shared/providers/random.server";

const INTERACTIVE_LEASE_MS = 60_000;
const IMMEDIATE = { behavior: "immediate" } as const;

type GateFailure =
  | Extract<SendResult, { status: "rate_limited" }>
  | { status: "refused"; code: "webhook_refused" }
  | { status: "rejected"; code: "sending_paused" };

/** Applies the queue's persistent Discord controls to direct user requests. */
export class ControlledDiscordGateway implements DiscordGateway {
  constructor(
    private readonly dependencies: {
      db: RelayDatabase["db"];
      clock: Clock;
      sendingPaused?: boolean;
      transport: DiscordGateway;
      identifyCredential: IdentifyCredential;
    },
  ) {}

  /** Fetches webhook metadata under the shared lease. */
  inspect(address: WebhookAddress): Promise<InspectResult> {
    return this.request({
      address,
      run: () => this.dependencies.transport.inspect(address),
    });
  }

  /** Sends a test message under the shared lease. */
  send(params: Parameters<DiscordGateway["send"]>[0]): Promise<SendResult> {
    return this.request({
      address: params.address,
      run: () => this.dependencies.transport.send(params),
    });
  }

  private async request<Result extends InspectResult | SendResult>(input: {
    address: WebhookAddress;
    run: () => Promise<Result>;
  }): Promise<Result | GateFailure> {
    const { db, clock, identifyCredential, sendingPaused } = this.dependencies;
    if (sendingPaused) {
      return { status: "rejected", code: "sending_paused" };
    }
    const { webhookId, token } = input.address;
    const credentialDigest = hashToken(token);
    const now = clock.now();
    const leaseUntil = now + INTERACTIVE_LEASE_MS;
    const blocked = db.transaction((tx): GateFailure | null => {
      if (isRefusedCredential({ db: tx, webhookId, credentialDigest })) {
        return { status: "refused", code: "webhook_refused" };
      }
      const until = webhookHold({ db: tx, webhookId });
      if (until > now) {
        return {
          status: "rate_limited",
          retryAfterMs: until - now,
          global: false,
        };
      }
      leaseWebhook({ db: tx, webhookId, leaseUntil });
      return null;
    }, IMMEDIATE);
    if (blocked) {
      return blocked;
    }
    let result: Result | undefined;
    try {
      result = await input.run();
      return result;
    } finally {
      const completedAt = clock.now();
      db.transaction((tx) => {
        if (!releaseWebhook({ db: tx, webhookId, leaseUntil })) {
          return;
        }
        if (result?.status === "refused") {
          refuseWebhookCredential({
            db: tx,
            webhookId,
            credentialDigest,
            identifyCredential,
            now: completedAt,
          });
        } else if (result?.status === "rate_limited") {
          blockWebhook({
            db: tx,
            webhookId: result.global ? undefined : webhookId,
            until: completedAt + result.retryAfterMs,
          });
        } else if (
          (result?.status === "sent" || result?.status === "inspected") &&
          result.resumeAfterMs != null
        ) {
          blockWebhook({
            db: tx,
            webhookId,
            until: completedAt + result.resumeAfterMs,
          });
        }
      }, IMMEDIATE);
    }
  }
}
