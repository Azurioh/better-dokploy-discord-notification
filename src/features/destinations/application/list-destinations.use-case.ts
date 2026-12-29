import type { DestinationRepository } from "@/features/destinations/application/ports";
import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";

/** Lists public destination summaries with the relay's configured time zone. */
export class ListDestinations {
  constructor(
    private readonly dependencies: {
      repository: DestinationRepository;
      timeZone: string;
    },
  ) {}

  /** Returns destination summaries for the owner's screen. */
  execute() {
    return {
      destinations: this.dependencies.repository.list().map((destination) => ({
        ...destination,
        name: scrubWebhookAddresses(destination.name),
        webhookName: scrubWebhookAddresses(destination.webhookName),
      })),
      timeZone: this.dependencies.timeZone,
    };
  }
}
