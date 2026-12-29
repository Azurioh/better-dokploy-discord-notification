/** Families and outcomes understood by the relay. */
export type EventKind =
  | "deployment_success"
  | "deployment_failure"
  | "database_backup_success"
  | "database_backup_failure"
  | "volume_backup_success"
  | "volume_backup_failure"
  | "dokploy_backup_success"
  | "dokploy_backup_failure"
  | "docker_cleanup"
  | "dokploy_restart"
  | "server_threshold"
  | "late_backup"
  | "test"
  | "unknown";

/** Situations that a rule can select. */
export type Situation = "back_to_normal" | "repeated_failures" | "late_backup";

/** Outcome of an operation reported by Dokploy. */
export type EventOutcome = "success" | "failure";

/** Returns the operation outcome represented by a normalized event kind. */
export function eventOutcome(kind: EventKind): EventOutcome | null {
  switch (kind) {
    case "deployment_success":
    case "database_backup_success":
    case "volume_backup_success":
    case "dokploy_backup_success":
    case "docker_cleanup":
    case "dokploy_restart":
      return "success";
    case "deployment_failure":
    case "database_backup_failure":
    case "volume_backup_failure":
    case "dokploy_backup_failure":
      return "failure";
    default:
      return null;
  }
}

/** A normalized notification with its relay receipt time. */
export type RelayEvent = {
  kind: EventKind;
  outcome: EventOutcome | null;
  situations: Situation[];
  project: string | null;
  application: string | null;
  environmentId: string | null;
  environmentName: string | null;
  server: string | null;
  serviceId: string | null;
  serviceType: string | null;
  databaseType: string | null;
  databaseName: string | null;
  volume: string | null;
  backupSizeBytes: number | null;
  errorText: string | null;
  buildLink: string | null;
  detailMessage: string | null;
  receivedAt: Date;
};
