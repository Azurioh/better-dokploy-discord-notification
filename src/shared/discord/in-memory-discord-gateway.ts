import type {
  DiscordGateway,
  InspectResult,
  SendResult,
} from "@/shared/discord/discord-gateway";
import type { DiscordMessage } from "@/shared/discord/discord-message";
import type { WebhookAddress } from "@/shared/discord/webhook-address";

/** Provides configurable Discord responses for application tests. */
export class InMemoryDiscordGateway implements DiscordGateway {
  inspected: WebhookAddress[] = [];
  sent: { address: WebhookAddress; message: DiscordMessage }[] = [];
  inspectResult: InspectResult = { status: "inspected", name: "Studio" };
  sendResult: SendResult = {
    status: "sent",
    discordMessageId: "100000000000000009",
    resumeAfterMs: null,
  };

  /** Records an inspection and returns the configured metadata result. */
  async inspect(address: WebhookAddress): Promise<InspectResult> {
    this.inspected.push(address);
    return this.inspectResult;
  }

  /** Records a send and returns the configured delivery result. */
  async send(params: {
    address: WebhookAddress;
    message: DiscordMessage;
  }): Promise<SendResult> {
    this.sent.push(params);
    return this.sendResult;
  }
}
