import { scrubWebhookAddresses } from "@/shared/discord/scrub-webhook-addresses";
import type { RelayEvent } from "@/shared/domain/dokploy-event";

function safeText(value: string | null): string | null {
  return value === null ? null : scrubWebhookAddresses(value);
}

/** Removes webhook credentials from the display fields of a notification. */
export function publicRelayEvent(event: RelayEvent): RelayEvent {
  const buildLink = safeText(event.buildLink);
  return {
    ...event,
    project: safeText(event.project),
    application: safeText(event.application),
    environmentId: safeText(event.environmentId),
    environmentName: safeText(event.environmentName),
    server: safeText(event.server),
    serviceId: safeText(event.serviceId),
    serviceType: safeText(event.serviceType),
    databaseType: safeText(event.databaseType),
    databaseName: safeText(event.databaseName),
    volume: safeText(event.volume),
    errorText: safeText(event.errorText),
    buildLink: buildLink === event.buildLink ? buildLink : null,
    detailMessage: safeText(event.detailMessage),
  };
}
