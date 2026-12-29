import { expect, it } from "vitest";
import { seriesKey } from "@/features/relay/domain/series-key";
import type { EventKind } from "@/shared/domain/dokploy-event";
import { eventFixture } from "@/shared/testing/event-builder";

const DEPLOYMENT = eventFixture({
  kind: "deployment_success",
  project: "shop",
  application: "api",
});

it("groups success and failure for a service by ID even after renames", () => {
  const prior = { ...DEPLOYMENT, serviceId: "service-a" };
  const later = {
    ...prior,
    kind: "deployment_failure",
    application: "new-name",
    project: "new-project",
  } as const;
  expect(seriesKey(prior)).not.toBeNull();
  expect(seriesKey(prior)).toBe(seriesKey(later));
  expect(seriesKey(prior)).not.toBe(
    seriesKey({ ...prior, serviceId: "service-b" }),
  );
});

it("uses names as fallback without ambiguity from separators", () => {
  const left = { ...DEPLOYMENT, project: 'shop","web', application: "api" };
  const right = { ...DEPLOYMENT, project: "shop", application: 'web","api' };
  expect(seriesKey(left)).not.toBeNull();
  expect(seriesKey(left)).not.toBe(seriesKey(right));
  expect(seriesKey({ ...DEPLOYMENT, project: null })).toBeNull();
  expect(seriesKey({ ...DEPLOYMENT, application: null })).toBeNull();
});

it("isolates operation families, databases and volumes", () => {
  const database = {
    ...DEPLOYMENT,
    kind: "database_backup_failure",
    databaseName: "main",
  } as const;
  const volume = {
    ...DEPLOYMENT,
    kind: "volume_backup_success",
    volume: "data",
  } as const;
  const keys = [
    DEPLOYMENT,
    database,
    { ...database, databaseName: "other" },
    volume,
    { ...volume, volume: "other" },
  ].map(seriesKey);
  expect(new Set(keys).size).toBe(keys.length);
});

it("tracks the Dokploy instance even without service metadata", () => {
  const success = seriesKey(eventFixture({ kind: "dokploy_backup_success" }));
  expect(success).not.toBeNull();
  expect(seriesKey(eventFixture({ kind: "dokploy_backup_failure" }))).toBe(
    success,
  );
});

const UNTRACKED: EventKind[] = [
  "docker_cleanup",
  "dokploy_restart",
  "test",
  "unknown",
  "server_threshold",
  "late_backup",
];
it.each(UNTRACKED)("does not group %s", (kind) => {
  expect(seriesKey({ ...DEPLOYMENT, kind })).toBeNull();
});
