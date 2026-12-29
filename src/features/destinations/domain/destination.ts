import { z } from "zod";
import { DestinationError } from "@/features/destinations/domain/errors";
import type { DiscordMessage } from "@/shared/discord/discord-message";
import {
  parseWebhookAddress,
  type WebhookAddress,
} from "@/shared/discord/webhook-address";

const NAME_LIMIT = 80;
const ADDRESS_LIMIT = 2048;
const WEBHOOK_TEXT = /https?:\/\/|\/webhooks\//i;
const name = z
  .string()
  .trim()
  .min(1, "Indique le nom du salon.")
  .max(NAME_LIMIT, "Le nom du salon est trop long.")
  .refine((value) => !WEBHOOK_TEXT.test(value), "Indique un nom de salon.");
function webhookField(optional: boolean) {
  return z
    .string()
    .max(ADDRESS_LIMIT, "L’adresse du webhook est trop longue.")
    .refine(
      (value) =>
        (optional && value === "") || parseWebhookAddress(value) !== null,
      "Copie une adresse de webhook Discord valide.",
    );
}
const id = z.number().int().positive().safe();

/** Validates the shared inputs for adding a destination. */
export const addDestinationInput = z.object({
  name,
  address: webhookField(false),
});
/** Validates an optional replacement address when editing a destination. */
export const updateDestinationFields = z.object({
  name,
  address: webhookField(true),
});
/** Validates edits submitted to a particular destination. */
export const updateDestinationInput = updateDestinationFields.extend({ id });
/** Validates a reference to a configured destination. */
export const destinationIdInput = z.object({ id });

/** Represents the destination data safe to render in the interface. */
export type Destination = {
  id: number;
  name: string;
  webhookName: string;
  status: "ok" | "refused";
  lastSentAt: number | null;
  ruleCount: number;
};

/** Represents the stored credential and delivery state kept on the server. */
export type StoredDestination = Omit<Destination, "ruleCount"> & {
  webhookId: string;
  threadId: string;
  tokenEncrypted: string;
  createdAt: number;
};

/** Represents a validated address and the result of its successful setup send. */
export type DestinationConnection = Pick<
  StoredDestination,
  "webhookId" | "threadId" | "tokenEncrypted" | "webhookName" | "lastSentAt"
>;

/** Builds a harmless test message with mentions disabled. */
export function destinationTestMessage(content: string): DiscordMessage {
  return {
    username: "Relais",
    content,
    embeds: [],
    allowed_mentions: { users: [], roles: [], parse: [] },
  };
}

/** Keeps a destination name from including its address credentials. */
export function assertSafeDestinationName(params: {
  name: string;
  address: WebhookAddress;
}): void {
  if (
    params.name.includes(params.address.token) ||
    params.name.includes(params.address.webhookId)
  ) {
    throw new DestinationError({
      code: "destination_invalid_name",
      status: 400,
    });
  }
}
