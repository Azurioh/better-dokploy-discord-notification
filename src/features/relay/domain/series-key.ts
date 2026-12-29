import type { EventKind, RelayEvent } from "@/shared/domain/dokploy-event";

const FAMILIES = new Map<
  EventKind,
  "deployment" | "database_backup" | "volume_backup" | "dokploy_backup"
>([
  ["deployment_success", "deployment"],
  ["deployment_failure", "deployment"],
  ["database_backup_success", "database_backup"],
  ["database_backup_failure", "database_backup"],
  ["volume_backup_success", "volume_backup"],
  ["volume_backup_failure", "volume_backup"],
  ["dokploy_backup_success", "dokploy_backup"],
  ["dokploy_backup_failure", "dokploy_backup"],
]);

/**
 * Identifies an operation series within one notification family.
 * @param event Notification to group.
 * @returns A collision-safe key, or null when the event has no identifiable series.
 */
export function seriesKey(event: RelayEvent): string | null {
  const family = FAMILIES.get(event.kind);
  if (!family) {
    return null;
  }
  if (family === "dokploy_backup") {
    return JSON.stringify([family]);
  }
  const { serviceId, project, application, databaseName, volume } = event;
  if (!serviceId && (!project || !application)) {
    return null;
  }
  const identity = serviceId
    ? ["id", serviceId]
    : ["name", project, application];
  const subjects = {
    deployment: null,
    database_backup: databaseName,
    volume_backup: volume,
  };
  const subject = subjects[family] ?? null;
  return JSON.stringify([family, ...identity, subject]);
}
