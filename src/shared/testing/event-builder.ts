import type { RelayEvent } from "@/shared/domain/dokploy-event";

/**
 * Creates a notification fixture with nullable details and a fixed receipt time.
 * @param overrides Fields needed by the test.
 * @returns A complete test event.
 */
export function eventFixture(overrides: Partial<RelayEvent> = {}): RelayEvent {
  return {
    kind: "unknown",
    outcome: null,
    situations: [],
    project: null,
    application: null,
    environmentId: null,
    environmentName: null,
    server: null,
    serviceId: null,
    serviceType: null,
    databaseType: null,
    databaseName: null,
    volume: null,
    backupSizeBytes: null,
    errorText: null,
    buildLink: null,
    detailMessage: null,
    receivedAt: new Date("2026-12-29T13:32:00Z"),
    ...overrides,
  };
}
