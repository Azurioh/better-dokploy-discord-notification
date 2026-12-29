import { connectDestination } from "@/features/destinations/application/add-destination.use-case";
import type {
  DestinationRepository,
  DestinationSecrets,
} from "@/features/destinations/application/ports";
import {
  assertSafeDestinationName,
  updateDestinationInput,
} from "@/features/destinations/domain/destination";
import { DestinationError } from "@/features/destinations/domain/errors";
import { destinationPurpose } from "@/shared/discord/destination-purpose";
import type { DiscordGateway } from "@/shared/discord/discord-gateway";
import type { Clock } from "@/shared/providers/clock";

/** Renames a destination or verifies and installs a replacement address. */
export class UpdateDestination {
  constructor(
    private readonly dependencies: {
      repository: DestinationRepository;
      gateway: DiscordGateway;
      secrets: DestinationSecrets;
      clock: Clock;
    },
  ) {}

  /** Applies a valid update after checking the stored destination. */
  async execute(input: {
    id: number;
    name: string;
    address: string;
  }): Promise<void> {
    const { id, name, address } = updateDestinationInput.parse(input);
    const { repository, secrets } = this.dependencies;
    const current = repository.find(id);
    if (!current) {
      throw new DestinationError({
        code: "destination_not_found",
        status: 404,
      });
    }
    if (address === "") {
      const token = secrets.decrypt({
        value: current.tokenEncrypted,
        purpose: destinationPurpose(current),
      });
      assertSafeDestinationName({
        name,
        address: {
          token,
          webhookId: current.webhookId,
          threadId: current.threadId || null,
        },
      });
      repository.update({ current, name });
      return;
    }
    const connection = await connectDestination({
      dependencies: this.dependencies,
      id,
      name,
      input: address,
    });
    repository.update({ current, name, connection });
  }
}
