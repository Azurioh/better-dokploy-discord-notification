import { expect, it } from "vitest";
import { WatchLateBackups } from "@/features/relay/application/watch-late-backups.use-case";
import { InMemoryMessageRepository } from "@/features/relay/infrastructure/in-memory-relay.repositories";
import { eventFixture } from "@/shared/testing/event-builder";

it("routes a late backup using the last backup's identity", () => {
  const hour = 3_600_000;
  const repository = new InMemoryMessageRepository(new Date(0));
  repository.defaultDestination = { id: 1, name: "Backups" };
  repository.series.push({
    observationId: 2,
    event: eventFixture({
      kind: "volume_backup_success",
      application: "Service",
      volume: "data",
      outcome: "success",
    }),
    seriesKey: "volume",
    lastReceivedAt: new Date(24 * hour),
    previousReceivedAt: new Date(0),
    lastAlertAt: null,
  });
  const watch = new WatchLateBackups({
    repository,
    clock: { now: () => 50 * hour },
    toDate: (timestamp) => new Date(timestamp),
    timeZone: "UTC",
  });
  watch.execute();
  expect(repository.completed[0]).toMatchObject({
    id: null,
    lateBackupOfId: 2,
    seriesKey: "volume",
    event: {
      kind: "late_backup",
      outcome: null,
      situations: ["late_backup"],
      application: "Service",
      volume: "data",
    },
    deliveries: [{ destination: { id: 1 } }],
  });
});
