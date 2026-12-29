import type {
  DestinationRepository,
  DestinationSecrets,
} from "@/features/destinations/application/ports";
import {
  addDestinationInput,
  assertSafeDestinationName,
  type DestinationConnection,
  destinationTestMessage,
} from "@/features/destinations/domain/destination";
import { DestinationError } from "@/features/destinations/domain/errors";
import { destinationPurpose } from "@/shared/discord/destination-purpose";
import type {
  DiscordGateway,
  InspectResult,
  SendResult,
} from "@/shared/discord/discord-gateway";
import { parseWebhookAddress } from "@/shared/discord/webhook-address";
import type { Clock } from "@/shared/providers/clock";

const CONNECTED = "Relais est connecté à ce salon.";

type Dependencies = {
  repository: DestinationRepository;
  gateway: DiscordGateway;
  secrets: DestinationSecrets;
  clock: Clock;
};

function connectionError(
  result: Exclude<InspectResult | SendResult, { status: "inspected" | "sent" }>,
): DestinationError {
  if (result.status === "rate_limited") {
    return new DestinationError({ code: "rate_limited", status: 429 });
  }
  return new DestinationError({ code: result.code, status: 422 });
}

/** Verifies and seals an address before a destination starts using it. */
export async function connectDestination(params: {
  dependencies: Dependencies;
  id?: number;
  name: string;
  input: string;
}): Promise<DestinationConnection> {
  const { dependencies, id, name, input } = params;
  const { repository, gateway, secrets, clock } = dependencies;
  const address = parseWebhookAddress(input);
  if (!address) {
    throw new DestinationError({
      code: "invalid_webhook_address",
      status: 400,
    });
  }
  assertSafeDestinationName({ name, address });
  const identity = {
    webhookId: address.webhookId,
    threadId: address.threadId ?? "",
  };
  repository.assertAvailable({ id, name, address: identity });
  const metadata = await gateway.inspect(address);
  if (metadata.status !== "inspected") {
    throw connectionError(metadata);
  }
  const sent = await gateway.send({
    address,
    message: destinationTestMessage(CONNECTED),
  });
  if (sent.status !== "sent") {
    throw connectionError(sent);
  }
  const lastSentAt = clock.now();
  return {
    ...identity,
    tokenEncrypted: secrets.encrypt({
      value: address.token,
      purpose: destinationPurpose(identity),
    }),
    webhookName: metadata.name,
    lastSentAt,
  };
}

/** Adds a destination only after Discord confirms its test message. */
export class AddDestination {
  constructor(private readonly dependencies: Dependencies) {}

  /** Verifies the address and stores the destination. */
  async execute(input: { name: string; address: string }): Promise<void> {
    const { name, address } = addDestinationInput.parse(input);
    const connection = await connectDestination({
      dependencies: this.dependencies,
      name,
      input: address,
    });
    this.dependencies.repository.add({
      ...connection,
      name,
      status: "ok",
      createdAt: this.dependencies.clock.now(),
    });
  }
}
