import type {
  DestinationRepository,
  DestinationSecrets,
  DestinationTestResult,
} from "@/features/destinations/application/ports";
import {
  destinationIdInput,
  destinationTestMessage,
} from "@/features/destinations/domain/destination";
import { DestinationError } from "@/features/destinations/domain/errors";
import { destinationPurpose } from "@/shared/discord/destination-purpose";
import type { DiscordGateway } from "@/shared/discord/discord-gateway";
import type { Clock } from "@/shared/providers/clock";

const TEST_MESSAGE = "Ceci est un message de test de Relais.";

/** Sends a synchronous test while respecting the destination delivery state. */
export class TestDestination {
  constructor(
    private readonly dependencies: {
      repository: DestinationRepository;
      gateway: DiscordGateway;
      secrets: DestinationSecrets;
      clock: Clock;
    },
  ) {}

  /** Sends a test and records its outcome against the claimed address. */
  async execute(input: { id: number }): Promise<DestinationTestResult> {
    const { id } = destinationIdInput.parse(input);
    const { repository, gateway, secrets, clock } = this.dependencies;
    const claimed = repository.find(id);
    if (!claimed) {
      throw new DestinationError({
        code: "destination_not_found",
        status: 404,
      });
    }
    if (claimed.status === "refused") {
      throw new DestinationError({ code: "webhook_refused", status: 409 });
    }
    const address = {
      webhookId: claimed.webhookId,
      token: secrets.decrypt({
        value: claimed.tokenEncrypted,
        purpose: destinationPurpose(claimed),
      }),
      threadId: claimed.threadId || null,
    };
    const result = await gateway.send({
      address,
      message: destinationTestMessage(TEST_MESSAGE),
    });
    if (result.status === "sent") {
      this.finish({ claimed, state: { lastSentAt: clock.now() } });
      return { status: "sent" };
    }
    if (result.status === "refused") {
      this.finish({ claimed, state: { status: "refused" } });
    }
    return {
      status: "failed",
      code: result.status === "rate_limited" ? "rate_limited" : result.code,
    };
  }

  private finish(
    params: Parameters<DestinationRepository["finishTest"]>[0],
  ): void {
    if (!this.dependencies.repository.finishTest(params)) {
      throw new DestinationError({ code: "destination_changed", status: 409 });
    }
  }
}
