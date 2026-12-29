import { z } from "zod";
import type {
  DeliveryClaim,
  DeliveryRepository,
  DeliveryResult,
} from "@/features/relay/application/ports";
import {
  MAX_RATE_LIMIT_AGE_MS,
  retryDelay,
} from "@/features/relay/domain/retry-policy";
import type {
  DiscordGateway,
  SendResult,
} from "@/shared/discord/discord-gateway";
import type { WebhookAddress } from "@/shared/discord/webhook-address";
import type { Clock } from "@/shared/providers/clock";

const PARALLEL_WEBHOOKS = 5;
const LEASE_MS = 60_000;
const payloadSchema = z.object({
  username: z.string(),
  content: z.string(),
  embeds: z.array(
    z.object({
      title: z.string(),
      color: z.number(),
      description: z.string().optional(),
      fields: z
        .array(
          z.object({
            name: z.string(),
            value: z.string(),
            inline: z.boolean(),
          }),
        )
        .optional(),
    }),
  ),
  allowed_mentions: z.object({
    users: z.array(z.string()),
    roles: z.array(z.string()),
    parse: z.array(z.literal("everyone")),
  }),
});

function readPayload(payload: string) {
  try {
    const data: unknown = JSON.parse(payload);
    return payloadSchema.safeParse(data);
  } catch {
    return null;
  }
}

/** Sends due frozen payloads, with shared leases and bounded parallelism. */
export class DeliverDue {
  constructor(
    private readonly dependencies: {
      repository: DeliveryRepository;
      gateway: DiscordGateway;
      clock: Clock;
      random: () => number;
      openAddress: (claim: DeliveryClaim) => WebhookAddress | null;
    },
  ) {}

  /** Claims a batch and waits for every send or result write to settle. */
  async execute(canPersist: () => boolean): Promise<void> {
    const { repository, clock } = this.dependencies;
    const claims = repository.claim({
      now: clock.now(),
      parallel: PARALLEL_WEBHOOKS,
      leaseMs: LEASE_MS,
      maxRateLimitAgeMs: MAX_RATE_LIMIT_AGE_MS,
    });
    const results = await Promise.allSettled(
      claims.map((claim) => this.deliver({ claim, canPersist })),
    );
    const failure = results.find((result) => result.status === "rejected");
    if (failure?.status === "rejected") {
      throw failure.reason;
    }
  }

  private async deliver(input: {
    claim: DeliveryClaim;
    canPersist: () => boolean;
  }): Promise<void> {
    const { claim, canPersist } = input;
    const { repository, clock } = this.dependencies;
    const result = await this.send(claim);
    if (canPersist()) {
      repository.finish({
        claim,
        result,
        now: clock.now(),
        maxRateLimitAgeMs: MAX_RATE_LIMIT_AGE_MS,
      });
    }
  }

  private async send(claim: DeliveryClaim): Promise<DeliveryResult> {
    const { gateway, openAddress, clock } = this.dependencies;
    const address = openAddress(claim);
    if (!address) {
      return { status: "failed", code: "address_unreadable" };
    }
    const payload = readPayload(claim.payload);
    if (!payload?.success) {
      return { status: "failed", code: "invalid_message" };
    }
    let result: SendResult;
    try {
      result = await gateway.send({ address, message: payload.data });
    } catch {
      return { status: "failed", code: "uncertain", countAttempt: true };
    }
    return this.transition({
      result,
      now: clock.now(),
      attempts: claim.attempts,
    });
  }

  private transition(input: {
    result: SendResult;
    now: number;
    attempts: number;
  }): DeliveryResult {
    const { result, now, attempts } = input;
    switch (result.status) {
      case "sent":
        return {
          status: "sent",
          discordMessageId: result.discordMessageId,
          blockedUntil:
            result.resumeAfterMs === null ? null : now + result.resumeAfterMs,
        };
      case "rate_limited":
        return {
          status: "rate_limited",
          blockedUntil: now + result.retryAfterMs,
          global: result.global,
        };
      case "unavailable": {
        const delay = retryDelay({
          previousAttempts: attempts,
          random: this.dependencies.random(),
        });
        if (delay !== null) {
          return {
            status: "retry",
            code: result.code,
            nextAttemptAt: now + delay,
          };
        }
        return { status: "failed", code: result.code, countAttempt: true };
      }
      case "uncertain":
        return { status: "failed", code: "uncertain", countAttempt: true };
      case "refused":
        return {
          status: "failed",
          code: result.code,
          refused: true,
          countAttempt: true,
        };
      case "rejected":
        return { status: "failed", code: result.code, countAttempt: true };
    }
  }
}
